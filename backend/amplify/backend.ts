import { defineBackend } from "@aws-amplify/backend";
import { Duration } from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import { IFunction } from "aws-cdk-lib/aws-lambda";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { storage } from "./storage/resource";
import { donationMatching } from "./functions/donation-matching/resource";
import { inventoryReservation } from "./functions/inventory-reservation/resource";
import { deliveryConfirmation } from "./functions/delivery-confirmation/resource";
import { rewardsProcessor } from "./functions/rewards-processor/resource";

export const backend = defineBackend({
  auth,
  data,
  storage,
  donationMatching,
  inventoryReservation,
  deliveryConfirmation,
  rewardsProcessor,
});

// C1/C2: least-privilege read access to the UserProfile table so the
// delivery-confirmation and donation-matching functions can read volunteer /
// shelter profiles (server-trusted shelter affiliation). References resolve to
// the physical UserProfile table at deploy time; no resource identifiers guessed.
backend.data.resources.tables["UserProfile"].grantReadData(backend.deliveryConfirmation.resources.lambda);
backend.data.resources.tables["UserProfile"].grantReadData(backend.donationMatching.resources.lambda);

// ---------------------------------------------------------------------------
// MVP authenticated HTTP API (API Gateway REST API v1)
// ---------------------------------------------------------------------------
// NOTE: REST API v1 is used instead of API Gateway HTTP API v2 because the
// existing Lambda handlers extract Cognito claims from
// `event.requestContext.authorizer.claims`
// (amplify/functions/shared/auth.ts:24-39). HTTP API v2 places claims under
// `event.requestContext.authorizer.jwt.claims` and offers no request-mapping
// remediation for Lambda integrations, so it would return 401 for every
// authenticated request without modifying handler business logic (forbidden by
// the integration constraints). REST API v1 popululates
// `requestContext.authorizer.claims` directly, keeping all handlers unchanged.

// CORS configuration shared by every route. The development origin is
// configured explicitly; the production origin must be added to allowOrigins
// before deploying to production (it is intentionally not invented here).
const corsOptions: apigw.CorsOptions = {
  allowOrigins: ["http://localhost:3000"],
  allowMethods: ["OPTIONS", "POST"],
  allowHeaders: ["Content-Type", "Authorization"],
  maxAge: Duration.seconds(86400),
};

const httpApi = new apigw.RestApi(backend.stack, "HeatWaveRestApi", {
  restApiName: "heatwave-api",
  description: "HeatWave MVP authenticated HTTP API",
  deployOptions: { stageName: "prod" },
});

// Cognito User Pools JWT authorizer backed by the existing Amplify Auth resource.
// Populates event.requestContext.authorizer.claims -> compatible with handlers.
// All routes require a valid Cognito ID token (no unauthenticated access).
const userPoolAuthorizer = new apigw.CognitoUserPoolsAuthorizer(
  backend.stack,
  "HeatWaveCognitoAuthorizer",
  {
    cognitoUserPools: [backend.auth.resources.userPool],
    authorizerName: "HeatWaveCognitoAuthorizer",
    identitySource: apigw.IdentitySource.header("Authorization"),
  }
);

/**
 * Register a POST route integrated with an existing Lambda, protected by the
 * Cognito authorizer, with least-privilege API-Gateway invoke permission.
 */
function addProtectedPostRoute(
  path: string,
  lambdaFn: IFunction,
  integration: apigw.LambdaIntegration
): void {
  const resource = httpApi.root.addResource(path, {
    defaultCorsPreflightOptions: corsOptions,
  });
  resource.addMethod("POST", integration, {
    authorizationType: apigw.AuthorizationType.COGNITO,
    authorizer: userPoolAuthorizer,
  });
  lambdaFn.addPermission(`AllowApiGatewayInvoke${path.charAt(0).toUpperCase() + path.slice(1)}`, {
    principal: new iam.ServicePrincipal("apigateway.amazonaws.com"),
    sourceArn: httpApi.arnForExecuteApi("POST", `/${path}`),
  });
}

// Route map: HTTP path -> existing Lambda function.
addProtectedPostRoute("donations", backend.donationMatching.resources.lambda, new apigw.LambdaIntegration(backend.donationMatching.resources.lambda));
addProtectedPostRoute("reservations", backend.inventoryReservation.resources.lambda, new apigw.LambdaIntegration(backend.inventoryReservation.resources.lambda));
addProtectedPostRoute("deliveries", backend.deliveryConfirmation.resources.lambda, new apigw.LambdaIntegration(backend.deliveryConfirmation.resources.lambda));
addProtectedPostRoute("rewards", backend.rewardsProcessor.resources.lambda, new apigw.LambdaIntegration(backend.rewardsProcessor.resources.lambda));

// Export the API endpoint to the frontend via Amplify outputs (readable under
// `custom.heatwaveApiEndpoint` in the generated client config).
backend.addOutput({ custom: { heatwaveApiEndpoint: httpApi.url } });
