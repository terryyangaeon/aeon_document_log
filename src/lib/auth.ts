import NextAuth from "next-auth";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "./prisma";
import { delay, verifyOtp, verifyScryptPassword } from "./otp";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  adapter: PrismaAdapter(prisma),
  providers: [
    MicrosoftEntraID({
      clientId: process.env.SSO_CLIENT_ID!,
      clientSecret: process.env.SSO_CLIENT_SECRET!,
      issuer: `https://login.microsoftonline.com/${process.env.SSO_TENANT_ID}/v2.0`,
    }),
    Credentials({
      id: "email-otp",
      name: "Email One-Time Password",
      credentials: {
        email: { label: "Email", type: "email" },
        code: { label: "Code", type: "text" },
      },
      async authorize(credentials) {
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const code =
          typeof credentials?.code === "string" ? credentials.code.trim() : "";

        if (!email || !code) {
          await delay(600);
          return null;
        }

        const appUser = await prisma.appUser.findFirst({
          where: { email: { equals: email, mode: "insensitive" }, isActive: true },
        });
        if (!appUser || appUser.accountType !== "email") {
          await delay(600);
          return null;
        }

        const ok = await verifyOtp(appUser.email, code);
        if (!ok) {
          await delay(600);
          return null;
        }

        return {
          id: `appuser:${appUser.id}`,
          email: appUser.email,
          name: appUser.name,
        };
      },
    }),
    Credentials({
      id: "email-password",
      name: "Email Backup Password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (process.env.PASSWORD_LOGIN === "0") {
          return null;
        }
        const email =
          typeof credentials?.email === "string"
            ? credentials.email.trim().toLowerCase()
            : "";
        const password =
          typeof credentials?.password === "string" ? credentials.password : "";

        if (!email || !password) {
          await delay(600);
          return null;
        }

        const appUser = await prisma.appUser.findFirst({
          where: { email: { equals: email, mode: "insensitive" }, isActive: true },
        });
        if (!appUser || appUser.accountType !== "email" || !appUser.passwordHash) {
          await delay(600);
          return null;
        }

        const ok = verifyScryptPassword(password, appUser.passwordHash);
        if (!ok) {
          await delay(600);
          return null;
        }

        return {
          id: `appuser:${appUser.id}`,
          email: appUser.email,
          name: appUser.name,
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  cookies: {
    pkceCodeVerifier: {
      name: "authjs.pkce.code_verifier",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: true,
      },
    },
  },
  pages: {
    signIn: "/",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user?.email) {
        try {
          const appUser = await prisma.appUser.findFirst({
            where: { email: { equals: user.email, mode: "insensitive" } },
          });
          token.role = appUser?.isActive ? appUser.role : "user";
        } catch {
          token.role = "user";
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (token?.sub) {
        session.user.id = token.sub;
      }
      if (token?.role) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (session.user as any).role = token.role;
      }
      return session;
    },
  },
});
