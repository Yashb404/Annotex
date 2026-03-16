import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { API_BASE_URL } from "@/lib/constants";
import type { ApiResponse, AuthPayload, AuthUser, RegisterRequest } from "@/lib/types";

type CredentialsInput = {
  mode?: "login" | "register";
  email?: string;
  password?: string;
  firstName?: string;
  lastName?: string;
  role?: RegisterRequest["role"];
};

type NextAuthUser = AuthUser & {
  accessToken?: string;
  refreshToken?: string;
};

const nextAuthSecret = process.env.NEXTAUTH_SECRET ?? process.env.AUTH_SECRET ?? "annotex-local-dev-secret";

export const authOptions: NextAuthOptions = {
  secret: nextAuthSecret,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        mode: { label: "Mode", type: "text" },
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        firstName: { label: "First name", type: "text" },
        lastName: { label: "Last name", type: "text" },
        role: { label: "Role", type: "text" },
      },
      async authorize(rawCredentials) {
        const credentials = rawCredentials as CredentialsInput | undefined;
        const mode = credentials?.mode === "register" ? "register" : "login";
        const email = credentials?.email?.trim();
        const password = credentials?.password;

        if (!email || !password) {
          return null;
        }

        const endpoint = `${API_BASE_URL}/auth/${mode}`;
        const body =
          mode === "register"
            ? {
                email,
                password,
                firstName: credentials?.firstName,
                lastName: credentials?.lastName,
                role: credentials?.role ?? "contributor",
              }
            : { email, password };

        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        });

        const payload = (await response.json()) as ApiResponse<AuthPayload>;

        if (!response.ok || !payload.success || !payload.data?.user) {
          return null;
        }

        return {
          ...payload.data.user,
          accessToken: payload.data.accessToken,
          refreshToken: payload.data.refreshToken,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const authUser = user as NextAuthUser;

        token.user = {
          id: authUser.id,
          email: authUser.email,
          firstName: authUser.firstName,
          lastName: authUser.lastName,
          role: authUser.role,
          walletAddress: authUser.walletAddress,
          isActive: authUser.isActive,
          totalEarnings: authUser.totalEarnings,
          tasksCompleted: authUser.tasksCompleted,
          accuracyRate: authUser.accuracyRate,
          createdAt: authUser.createdAt,
        };
        token.accessToken = authUser.accessToken;
        token.refreshToken = authUser.refreshToken;
      }

      return token;
    },
    async session({ session, token }) {
      if (token.user) {
        session.user = token.user as AuthUser;
      }

      session.accessToken = token.accessToken as string | undefined;
      session.refreshToken = token.refreshToken as string | undefined;

      return session;
    },
  },
};
