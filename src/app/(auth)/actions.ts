"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hasSupabasePublicEnv } from "@/lib/supabase/env";
import { fetchProfileByUserId, isProfileApproved } from "@/lib/auth/session";

export interface AuthFormState {
  error?: string;
  successMessage?: string;
  needsEmailConfirmation?: boolean;
  fields?: {
    username?: string;
    email?: string;
    identifier?: string;
  };
}

const USERNAME_PATTERN = /^[a-z0-9_.-]{3,32}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signupAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const username = String(formData.get("username") ?? "")
    .trim()
    .toLowerCase();
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  const preservedFields = { username, email };

  if (!hasSupabasePublicEnv()) {
    return {
      error:
        "Supabase environment variables are missing. Configure .env.local before signing up.",
      fields: preservedFields,
    };
  }

  if (!USERNAME_PATTERN.test(username)) {
    return {
      error:
        "Username must be 3-32 characters using only lowercase letters, numbers, '.', '_', or '-'.",
      fields: preservedFields,
    };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return {
      error: "Please enter a valid email address.",
      fields: preservedFields,
    };
  }

  if (password.length < 8) {
    return {
      error: "Password must be at least 8 characters long.",
      fields: preservedFields,
    };
  }

  if (password !== confirmPassword) {
    return {
      error: "Passwords do not match.",
      fields: preservedFields,
    };
  }

  let hasSession = false;

  try {
    const supabase = await createClient();

    const { data: availability, error: availabilityError } = await supabase.rpc(
      "check_signup_availability",
      {
        p_username: username,
        p_email: email,
      }
    );

    if (availabilityError) {
      if (availabilityError.code === "PGRST202") {
        return {
          error:
            "Database setup is incomplete: run the updated db/schema.sql in your Supabase SQL Editor to enable username signup.",
          fields: preservedFields,
        };
      }
      return {
        error: `Unable to verify username/email availability: ${availabilityError.message}`,
        fields: preservedFields,
      };
    }

    const row = Array.isArray(availability) ? availability[0] : availability;
    if (row && row.username_available === false) {
      return {
        error: "That username is already taken. Choose another.",
        fields: preservedFields,
      };
    }
    if (row && row.email_available === false) {
      return {
        error: "An account with this email already exists.",
        fields: preservedFields,
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          username,
        },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already registered") || msg.includes("already exists")) {
        return {
          error: "An account with this email already exists.",
          fields: preservedFields,
        };
      }
      if (msg.includes("profiles_username_lower_uidx")) {
        return {
          error: "That username is already taken. Choose another.",
          fields: preservedFields,
        };
      }
      if (msg.includes("profiles_email_lower_uidx")) {
        return {
          error: "An account with this email already exists.",
          fields: preservedFields,
        };
      }
      return { error: error.message, fields: preservedFields };
    }

    // Supabase returns empty identities when email confirmation is enabled and the email already exists.
    if (
      data.user &&
      Array.isArray(data.user.identities) &&
      data.user.identities.length === 0
    ) {
      return {
        error: "An account with this email already exists.",
        fields: preservedFields,
      };
    }

    hasSession = Boolean(data.session);
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `Sign-up failed: ${err.message}`
          : "Unexpected error while creating your account.",
      fields: preservedFields,
    };
  }

  if (hasSession) {
    redirect("/pending-approval");
  }

  return {
    successMessage:
      "Account created with pending status (no elevated role). Please verify your email if prompted, then sign in to check admin approval.",
  };
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const preservedFields = { identifier };

  if (!hasSupabasePublicEnv()) {
    return {
      error:
        "Supabase environment variables are missing. Configure .env.local before signing in.",
      fields: preservedFields,
    };
  }

  if (!identifier || !password) {
    return {
      error: "Enter your username or email and password.",
      fields: preservedFields,
    };
  }

  let approved = false;

  try {
    const supabase = await createClient();

    let resolvedEmail: string | null = null;
    if (identifier.includes("@")) {
      resolvedEmail = identifier.toLowerCase();
    } else {
      const { data: lookedUpEmail, error: lookupError } = await supabase.rpc(
        "resolve_login_email",
        { p_identifier: identifier.toLowerCase() }
      );

      if (lookupError?.code === "PGRST202") {
        return {
          error:
            "Username login requires the updated db/schema.sql to be executed in Supabase SQL Editor. Use your email or apply db/schema.sql first.",
          fields: preservedFields,
        };
      }

      if (lookupError || typeof lookedUpEmail !== "string" || !lookedUpEmail) {
        return {
          error: "Invalid username/email or password.",
          fields: preservedFields,
        };
      }

      resolvedEmail = lookedUpEmail.toLowerCase();
    }

    const { data: authData, error: signInError } =
      await supabase.auth.signInWithPassword({
        email: resolvedEmail,
        password,
      });

    if (signInError || !authData.user) {
      if (
        signInError?.message.toLowerCase().includes("email not confirmed")
      ) {
        return {
          error:
            "Please confirm your email address before signing in. Check your inbox for the verification link, use Resend Confirmation Email below, or ask your Admin to confirm your user in Supabase Authentication -> Users.",
          needsEmailConfirmation: true,
          fields: preservedFields,
        };
      }
      return {
        error: "Invalid username/email or password.",
        fields: preservedFields,
      };
    }

    const profile = await fetchProfileByUserId(supabase, authData.user.id);
    approved = isProfileApproved(profile);

    if (approved) {
      const cookieStore = await cookies();
      cookieStore.set("copra_pw_entered", "1", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 20,
      });
    }
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `Sign-in failed: ${err.message}`
          : "Unexpected error while signing in.",
      fields: preservedFields,
    };
  }

  redirect(approved ? "/dashboard" : "/pending-approval");
}

export async function resendConfirmationAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const identifier = String(formData.get("identifier") ?? "").trim();
  const preservedFields = { identifier };

  if (!hasSupabasePublicEnv()) {
    return {
      error:
        "Supabase environment variables are missing. Configure .env.local first.",
      fields: preservedFields,
    };
  }

  if (!identifier) {
    return {
      error: "Enter your username or email first to resend confirmation.",
      needsEmailConfirmation: true,
      fields: preservedFields,
    };
  }

  try {
    const supabase = await createClient();
    let resolvedEmail: string | null = null;

    if (identifier.includes("@")) {
      resolvedEmail = identifier.toLowerCase();
    } else {
      const { data: lookedUpEmail } = await supabase.rpc(
        "resolve_login_email",
        { p_identifier: identifier.toLowerCase() }
      );
      if (typeof lookedUpEmail === "string" && lookedUpEmail) {
        resolvedEmail = lookedUpEmail.toLowerCase();
      }
    }

    if (!resolvedEmail) {
      return {
        error: "Could not find an account matching that username or email.",
        needsEmailConfirmation: true,
        fields: preservedFields,
      };
    }

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: resolvedEmail,
    });

    if (error) {
      return {
        error: `Could not resend confirmation email: ${error.message}`,
        needsEmailConfirmation: true,
        fields: preservedFields,
      };
    }

    return {
      successMessage:
        "Confirmation email sent. Check your inbox (and spam folder), click the link, and then sign in.",
      needsEmailConfirmation: true,
      fields: preservedFields,
    };
  } catch (err) {
    return {
      error:
        err instanceof Error
          ? `Failed to resend confirmation: ${err.message}`
          : "Unexpected error while resending confirmation email.",
      needsEmailConfirmation: true,
      fields: preservedFields,
    };
  }
}
