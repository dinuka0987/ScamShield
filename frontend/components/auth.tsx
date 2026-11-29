"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { mutate, User } from "@/lib/api";
import { Button, Notice } from "./ui";

const schema = z.object({
  email: z.union([z.email(), z.literal("")]),
  password: z.string(),
  name: z.string(),
  token: z.string(),
});
type Fields = z.infer<typeof schema>;
export function Auth({
  path,
  onUser,
}: {
  path: string;
  onUser: (user: User | null) => void;
}) {
  const mode = path.slice(1),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Fields>({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "", name: "", token: "" },
  });
  useEffect(() => {
    setValue(
      "token",
      new URLSearchParams(window.location.hash.slice(1)).get("token") || "",
    );
    history.replaceState(null, "", window.location.pathname);
  }, [setValue]);
  const title = (
    {
      login: "Welcome back",
      register: "Create your account",
      "forgot-password": "Reset your password",
      "reset-password": "Choose a new password",
      "verify-email": "Verify your email",
    } as Record<string, string>
  )[mode];
  async function submit(data: Fields) {
    setError("");
    setStatus("");
    try {
      if (mode === "login") {
        const user = await mutate<User>("/auth/login", {
          email: data.email,
          password: data.password,
        });
        onUser(user);
        window.location.assign("/dashboard");
        return;
      }
      const payload =
        mode === "register"
          ? { email: data.email, password: data.password, name: data.name }
          : mode === "forgot-password"
            ? { email: data.email }
            : mode === "reset-password"
              ? { token: data.token, password: data.password }
              : { token: data.token };
      const result = await mutate<{ message: string }>(
        "/auth/" + mode,
        payload,
      );
      setStatus(result.message);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <div className="auth-panel panel">
      <span className="eyebrow">YOUR PERSONAL SAFETY WORKSPACE</span>
      <h1>{title}</h1>
      <p className="muted">
        Save checks, build your awareness and keep track of reports.
      </p>
      <form onSubmit={handleSubmit(submit)}>
        {mode === "register" && (
          <label>
            Name
            <input
              {...register("name")}
              required
              maxLength={100}
              autoComplete="name"
            />
          </label>
        )}
        {["login", "register", "forgot-password"].includes(mode) && (
          <label>
            Email
            <input
              {...register("email")}
              type="email"
              required
              maxLength={254}
              autoComplete="email"
            />
            {errors.email && (
              <span role="alert">Enter a valid email address.</span>
            )}
          </label>
        )}
        {["login", "register", "reset-password"].includes(mode) && (
          <label>
            Password
            <input
              {...register("password")}
              aria-label="Password"
              aria-describedby="password-help"
              type="password"
              minLength={12}
              maxLength={128}
              required
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
            />
            <small id="password-help">
              Use at least 12 characters and a unique password.
            </small>
          </label>
        )}
        {["reset-password", "verify-email"].includes(mode) && (
          <label>
            One-time token
            <input
              {...register("token")}
              required
              minLength={32}
              maxLength={128}
              autoComplete="off"
            />
            <small>
              Prefilled from the link in your email. Tokens expire after one
              hour.
            </small>
          </label>
        )}
        <Button disabled={isSubmitting}>
          {isSubmitting
            ? "Please wait…"
            : mode === "login"
              ? "Sign in"
              : mode === "register"
                ? "Create account"
                : mode === "forgot-password"
                  ? "Send reset link"
                  : mode === "verify-email"
                    ? "Verify email"
                    : "Save password"}
        </Button>
      </form>
      {error && <Notice error>{error}</Notice>}
      {status && <Notice>{status}</Notice>}
      <div className="auth-links">
        <Link href="/login">Sign in</Link>
        <Link href="/register">Create account</Link>
        <Link href="/forgot-password">Forgot password?</Link>
      </div>
      {mode === "login" && (
        <Button
          variant="ghost"
          onClick={handleSubmit(async (data) => {
            try {
              const result = await mutate<{ message: string }>(
                "/auth/resend-verification",
                { email: data.email },
              );
              setStatus(result.message);
            } catch (err) {
              setError((err as Error).message);
            }
          })}
        >
          Resend verification email
        </Button>
      )}
    </div>
  );
}
