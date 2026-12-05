import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router";
import { ApiError } from "../api";
import { useAuth } from "../auth";
import { AuthField, AuthShell, authInputClass, SubmitButton } from "../components/AuthShell";

export default function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to="/" replace />;

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors(({ [key]: _removed, ...rest }) => rest);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const missing: Record<string, string> = {};
    if (!form.name.trim()) missing.name = "Add your name";
    if (!form.email.trim()) missing.email = "Add your work email";
    if (form.password.length < 8) missing.password = "Use at least 8 characters";
    setErrors(missing);
    setFormError(null);
    if (Object.keys(missing).length > 0) return;

    setBusy(true);
    try {
      await signup(form.name, form.email, form.password);
      navigate("/", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields).length > 0) setErrors(err.fields);
      else setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      eyebrow="New account"
      title={
        <>
          Get
          <br />
          help<span className="text-signal">.</span>
        </>
      }
      subtitle="Create an account to report IT problems and follow them until they're fixed."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-signal-soft hover:text-cream">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {formError && (
          <p role="alert" className="rounded-xl border border-urgent/40 bg-urgent/10 px-4 py-3 text-sm">
            {formError}
          </p>
        )}
        <AuthField id="name" label="Your name" error={errors.name}>
          <input
            id="name"
            autoComplete="name"
            autoFocus
            value={form.name}
            onChange={(e) => update("name", e.target.value)}
            placeholder="Priya Shah"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "name-error" : undefined}
            className={authInputClass}
          />
        </AuthField>
        <AuthField id="email" label="Work email" error={errors.email}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => update("email", e.target.value)}
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "email-error" : undefined}
            className={authInputClass}
          />
        </AuthField>
        <AuthField
          id="password"
          label="Password"
          error={errors.password}
          hint="At least 8 characters. A short sentence works great."
        >
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => update("password", e.target.value)}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? "password-error" : undefined}
            className={authInputClass}
          />
        </AuthField>
        <SubmitButton busy={busy}>{busy ? "Creating your account…" : "Create account"}</SubmitButton>
      </form>
    </AuthShell>
  );
}
