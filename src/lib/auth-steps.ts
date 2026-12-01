import type { useSignIn, useSignUp } from "@clerk/expo";

export type AuthMode =
  | "sign-in"
  | "sign-in-code"
  | "sign-up"
  | "verify"
  | "reset-request"
  | "reset-code"
  | "reset-password";
export type AuthFormValues = { email: string; password: string; code: string };

type SignIn = ReturnType<typeof useSignIn>["signIn"];
type SignUp = ReturnType<typeof useSignUp>["signUp"];

function checkResult(result: { error?: unknown }) {
  if (result.error) throw result.error;
}

export async function sendAuthCode(mode: AuthMode, signIn: SignIn, signUp: SignUp) {
  const result =
    mode === "sign-in-code"
      ? await signIn.mfa.sendEmailCode()
      : mode === "verify"
        ? await signUp.verifications.sendEmailCode()
        : await signIn.resetPasswordEmailCode.sendCode();
  checkResult(result);
}

export async function submitAuthStep(
  mode: AuthMode,
  values: AuthFormValues,
  signIn: SignIn,
  signUp: SignUp,
): Promise<AuthMode | void> {
  if (mode === "reset-request") {
    checkResult(await signIn.create({ identifier: values.email.trim() }));
    checkResult(await signIn.resetPasswordEmailCode.sendCode());
    return "reset-code";
  }
  if (mode === "reset-code") {
    checkResult(
      await signIn.resetPasswordEmailCode.verifyCode({
        code: values.code.trim(),
      }),
    );
    return "reset-password";
  }
  if (mode === "reset-password") {
    checkResult(
      await signIn.resetPasswordEmailCode.submitPassword({
        password: values.password,
      }),
    );
    checkResult(await signIn.finalize());
    return;
  }
  if (mode === "sign-in") {
    checkResult(
      await signIn.password({
        identifier: values.email.trim(),
        password: values.password,
      }),
    );
    if (
      (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") &&
      signIn.supportedSecondFactors?.some((factor) => factor.strategy === "email_code")
    ) {
      checkResult(await signIn.mfa.sendEmailCode());
      return "sign-in-code";
    }
    if (signIn.status !== "complete") {
      throw new Error("Additional verification is required. Try signing in with Google.");
    }
    checkResult(await signIn.finalize());
    return;
  }

  if (mode === "sign-in-code") {
    checkResult(await signIn.mfa.verifyEmailCode({ code: values.code.trim() }));
    if (signIn.status !== "complete") {
      throw new Error("That code could not be verified. Please try again.");
    }
    checkResult(await signIn.finalize());
    return;
  }

  if (mode === "sign-up") {
    checkResult(
      await signUp.create({
        emailAddress: values.email.trim(),
        password: values.password,
      }),
    );
    checkResult(await signUp.verifications.sendEmailCode());
    return "verify";
  }

  checkResult(
    await signUp.verifications.verifyEmailCode({
      code: values.code.trim(),
    }),
  );
  if (signUp.status !== "complete" || !signUp.createdSessionId) {
    throw new Error("That code could not be verified. Please try again.");
  }
  checkResult(await signUp.finalize());
}
