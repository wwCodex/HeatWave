import { defineAuth } from "@aws-amplify/backend";

export const auth = defineAuth({
  loginWith: {
    email: {
      verificationEmailStyle: "CODE",
      verificationEmailSubject: "Welcome to HeatWave - Verify your email",
      verificationEmailBody: (createCode: () => string) => `Your HeatWave verification code is ${createCode()}`,
    },
  },
  userAttributes: {
    preferredUsername: {
      required: false,
      mutable: true,
    },
  },
  groups: ["DONOR", "VOLUNTEER", "SHELTER", "ADMIN"],
  accountRecovery: "EMAIL_ONLY",
});