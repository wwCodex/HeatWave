import type { APIGatewayProxyHandler, APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import {
  DynamoDBClient,
  TransactWriteItemsCommand,
  GetItemCommand,
  QueryCommand,
} from "@aws-sdk/client-dynamodb";
import { marshall, unmarshall } from "@aws-sdk/util-dynamodb";
import { randomUUID } from "crypto";
import {
  extractAuthContext,
  requireRole,
  AuthenticatedUser,
} from "../shared/auth";

const ddb = new DynamoDBClient({ region: process.env.AWS_REGION });

const REWARD_TABLE = process.env.REWARD_TABLE_NAME!;
const USER_PROFILE_TABLE = process.env.USER_PROFILE_TABLE_NAME!;
const DONATION_TABLE = process.env.DONATION_TABLE_NAME!;
const PICKUP_TABLE = process.env.PICKUP_TABLE_NAME!;
const AUDIT_TABLE = process.env.AUDIT_TABLE_NAME!;

interface AwardRewardArgs {
  donorId: string;
  donationId: string;
  points: number;
  reason: string;
}

interface UserProfileItem {
  userId: string;
  rewardPoints: number;
  totalDonations: number;
  [key: string]: unknown;
}

interface DonationItem {
  id: string;
  donorId: string;
  status: string;
  [key: string]: unknown;
}

interface PickupItem {
  id: string;
  donationId: string;
  status: string;
  [key: string]: unknown;
}

interface RewardItem {
  id: string;
  donorId: string;
  donationId: string;
  status: string;
  [key: string]: unknown;
}

function createAuditEvent(
  eventType: string,
  entityId: string,
  entityType: string,
  userId: string,
  userRole: string,
  previousState: Record<string, unknown>,
  newState: Record<string, unknown>,
  metadata: Record<string, unknown> = {}
) {
  return {
    Put: {
      TableName: AUDIT_TABLE,
      Item: marshall({
        id: randomUUID(),
        eventType,
        entityId,
        entityType,
        userId,
        userRole,
        previousState,
        newState,
        metadata,
        timestamp: new Date().toISOString(),
      }),
    },
  };
}

async function queryByIndex(
  tableName: string,
  indexName: string,
  keyConditionExpression: string,
  expressionAttributeValues: Record<string, unknown>
) {
  const result = await ddb.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: indexName,
      KeyConditionExpression: keyConditionExpression,
      ExpressionAttributeValues: marshall(expressionAttributeValues),
    })
  );
  return result.Items ? result.Items.map((item) => unmarshall(item)) : [];
}

async function handleAwardRewardPoints(
  args: AwardRewardArgs,
  authUser: AuthenticatedUser
) {
  const { donorId, donationId, points, reason } = args;

  // CRITICAL SECURITY FIX: Only ADMIN can award rewards
  // Donors must NEVER be able to award themselves points
  const authCheck = requireRole({ user: authUser, error: undefined }, ["ADMIN"]);
  if (!authCheck.success) {
    return authCheck.error as { statusCode: number; body: string };
  }

  if (
    !donorId ||
    !donationId ||
    typeof points !== "number" ||
    !Number.isInteger(points) ||
    points <= 0 ||
    !reason
  ) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing or invalid required fields" }) };
  }

  // Verify donation exists and is in a state that qualifies for rewards
  const getDonationResult = await ddb.send(
    new GetItemCommand({
      TableName: DONATION_TABLE,
      Key: marshall({ id: donationId }),
    })
  );

  if (!getDonationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Donation not found" }) };
  }

  const donation = unmarshall(getDonationResult.Item) as DonationItem;

  if (donation.donorId !== donorId) {
    return { statusCode: 403, body: JSON.stringify({ error: "Donation does not belong to this donor" }) };
  }

  // Check if donation was picked up and inspected
  if (donation.status !== "INSPECTED" && donation.status !== "IN_INVENTORY" && donation.status !== "DELIVERED" && donation.status !== "COMPLETED") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Donation must be inspected before rewards can be awarded. Current status: ${donation.status}` }),
    };
  }

  // Check if pickup was completed
  const pickups = await queryByIndex(PICKUP_TABLE, "byDonation", "donationId = :donationId", { ":donationId": donationId });

  if (pickups.length === 0) {
    return { statusCode: 409, body: JSON.stringify({ error: "No pickup record found for this donation" }) };
  }

  const pickup = pickups[0] as PickupItem;

  if (pickup.status !== "INSPECTION_COMPLETE") {
    return {
      statusCode: 409,
      body: JSON.stringify({ error: `Pickup inspection not complete. Current status: ${pickup.status}` }),
    };
  }

  // Check if reward already awarded for this donation.
  // Deterministic ID (reward#<donationId>) makes this check idempotency-safe:
  // concurrent requests converge on the same ID, and a strongly consistent
  // GetItem detects a record created by another in-flight request.
  const rewardId = `reward#${donationId}`;
  const getExistingRewardResult = await ddb.send(
    new GetItemCommand({
      TableName: REWARD_TABLE,
      Key: marshall({ id: rewardId }),
      ConsistentRead: true,
    })
  );

  if (getExistingRewardResult.Item) {
    const existingReward = unmarshall(getExistingRewardResult.Item) as RewardItem;
    if (existingReward.status === "AWARDED") {
      return {
        statusCode: 409,
        body: JSON.stringify({ error: "Reward already awarded for this donation" }),
      };
    }
    // Record exists but not AWARDED (PENDING/REVOKED) — do not create a duplicate.
    return {
      statusCode: 409,
      body: JSON.stringify({ error: "Reward already exists for this donation" }),
    };
  }

  // Get donor profile
  const getProfileResult = await ddb.send(
    new GetItemCommand({
      TableName: USER_PROFILE_TABLE,
      Key: marshall({ userId: donorId }),
    })
  );

  if (!getProfileResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Donor profile not found" }) };
  }

  const profile = unmarshall(getProfileResult.Item) as UserProfileItem;
  const now = new Date().toISOString();

  const rewardItem = {
    id: rewardId,
    donorId,
    donationId,
    points,
    reason,
    awardedBy: authUser.userId,
    awardedAt: now,
    status: "AWARDED",
    createdAt: now,
    updatedAt: now,
  };

  const previousProfileState = { ...profile };
  const updatedProfile = {
    ...profile,
    rewardPoints: (profile.rewardPoints || 0) + points,
    totalDonations: (profile.totalDonations || 0) + 1,
    updatedAt: now,
  };

  const previousRewardState = {};
  const newRewardState = rewardItem;

  await ddb.send(
    new TransactWriteItemsCommand({
      TransactItems: [
        // Create reward record with deterministic ID.
        // attribute_not_exists(id) serializes concurrent creation: only one
        // transaction succeeds, the rest get TransactionCanceledException.
        {
          Put: {
            TableName: REWARD_TABLE,
            Item: marshall(rewardItem),
            ConditionExpression: "attribute_not_exists(id)",
          },
        },
        // Update donor profile reward points atomically (relative update).
        // if_not_exists(...) defaults missing attributes to 0, preventing NaN.
        // Relative math on the stored value prevents lost updates under concurrency.
        {
          Update: {
            TableName: USER_PROFILE_TABLE,
            Key: marshall({ userId: donorId }),
            UpdateExpression:
              "SET rewardPoints = if_not_exists(rewardPoints, :zero) + :points, totalDonations = if_not_exists(totalDonations, :zero) + :one, updatedAt = :now",
            ExpressionAttributeValues: marshall({
              ":points": points,
              ":one": 1,
              ":zero": 0,
              ":now": now,
            }),
          },
        },
        // Audit event for reward awarded
        createAuditEvent(
          "REWARD_AWARDED",
          rewardId,
          "REWARD",
          authUser.userId,
          "ADMIN",
          previousRewardState,
          newRewardState,
          { donorId, donationId, points, reason }
        ),
        // Audit event for profile updated
        createAuditEvent(
          "REWARD_AWARDED",
          donorId,
          "USER_PROFILE",
          authUser.userId,
          "ADMIN",
          previousProfileState,
          updatedProfile,
          { rewardId, donationId, pointsAdded: points }
        ),
      ],
    })
  );

  return {
    statusCode: 200,
    body: JSON.stringify({
      ...rewardItem,
      donorProfile: updatedProfile,
    }),
  };
}

async function handleCheckRewardEligibility(
  args: { donationId: string },
  authUser: AuthenticatedUser
) {
  const { donationId } = args;

  // Verify authentication
  if (!authUser) {
    return { statusCode: 401, body: JSON.stringify({ error: "Unauthorized" }) };
  }

  if (!donationId) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing donationId" }) };
  }

  const getDonationResult = await ddb.send(
    new GetItemCommand({
      TableName: DONATION_TABLE,
      Key: marshall({ id: donationId }),
    })
  );

  if (!getDonationResult.Item) {
    return { statusCode: 404, body: JSON.stringify({ error: "Donation not found" }) };
  }

  const donation = unmarshall(getDonationResult.Item) as DonationItem;

  // Authorization: Only the donor who owns this donation or an ADMIN can check eligibility
  // This prevents enumeration of other donors' reward eligibility
  const isOwner = donation.donorId === authUser.userId;
  const isAdmin = authUser.isAdmin;

  if (!isOwner && !isAdmin) {
    return {
      statusCode: 403,
      body: JSON.stringify({ error: "Forbidden: You can only check eligibility for your own donations" }),
    };
  }

  // Check pickup status
  const pickups = await queryByIndex(PICKUP_TABLE, "byDonation", "donationId = :donationId", { ":donationId": donationId });

  let pickupStatus = "NONE";
  if (pickups.length > 0) {
    const pickup = pickups[0] as PickupItem;
    pickupStatus = pickup.status;
  }

  // Check existing reward
  const rewards = await queryByIndex(REWARD_TABLE, "byDonation", "donationId = :donationId", { ":donationId": donationId });

  let rewardStatus = "NONE";
  if (rewards.length > 0) {
    const reward = rewards[0] as RewardItem;
    rewardStatus = reward.status;
  }

  const eligible =
    (donation.status === "INSPECTED" ||
      donation.status === "IN_INVENTORY" ||
      donation.status === "DELIVERED" ||
      donation.status === "COMPLETED") &&
    pickupStatus === "INSPECTION_COMPLETE" &&
    rewardStatus !== "AWARDED";

  return {
    statusCode: 200,
    body: JSON.stringify({
      eligible,
      donationStatus: donation.status,
      pickupStatus,
      rewardStatus,
      reason: eligible
        ? "Donation verified and ready for reward"
        : "Donation not yet eligible for reward",
    }),
  };
}

/**
 * Core request-processing logic, extracted for testability.
 * Takes only the API Gateway event and returns a guaranteed APIGatewayProxyResult.
 */
export async function processEvent(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  console.log("rewards-processor invoked", JSON.stringify(event, null, 2));

  try {
    // Extract authentication context
    const authContext = extractAuthContext(event);
    if (!authContext.user) {
      return authContext.error as APIGatewayProxyResult;
    }

    const body = JSON.parse(event.body || "{}") as Record<string, unknown>;
    const operation = (body.operation as string) || "awardRewardPoints";
    const arguments_ = body.arguments as Record<string, unknown>;

    switch (operation) {
      case "awardRewardPoints":
        return await handleAwardRewardPoints(arguments_ as unknown as AwardRewardArgs, authContext.user);
      case "checkRewardEligibility":
        return await handleCheckRewardEligibility(arguments_ as unknown as { donationId: string }, authContext.user);
      default:
        return {
          statusCode: 400,
          body: JSON.stringify({ error: `Unknown operation: ${operation}` }),
        };
    }
  } catch (error) {
    console.error("Error in rewards-processor:", error);

    if (error instanceof Error && error.name === "TransactionCanceledException") {
      // Inspect cancellation reasons to distinguish a duplicate reward
      // (deterministic ID Put failed with ConditionalCheckFailed) from an
      // unrelated transaction conflict (throttling, validation, etc.).
      // The reward Put is the only conditional item in the transaction
      // (attribute_not_exists(id)), so any ConditionalCheckFailed reason
      // means the reward already exists — an idempotent duplicate.
      const txErr = error as Error & {
        cancellationReasons?: Array<{ Code?: string; Item?: Record<string, unknown> }>;
      };
      const reasons = txErr.cancellationReasons;
      const isDuplicateReward =
        Array.isArray(reasons) &&
        reasons.some((reason) => reason.Code === "ConditionalCheckFailed");

      if (isDuplicateReward) {
        return {
          statusCode: 409,
          body: JSON.stringify({
            error: "Reward already awarded for this donation",
          }),
        };
      }

      // Cancellation reasons unavailable or ambiguous: do not falsely
      // report a duplicate. Return an appropriate server error.
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Transaction cancelled. Please retry." }),
      };
    }

    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Internal server error" }),
    };
  }
}

/**
 * AWS Lambda entry point - compatible with Amplify/AWS Lambda runtime.
 * Delegates to processEvent for the actual logic.
 */
export const handler: APIGatewayProxyHandler = async (event, _context, _callback) => {
  return await processEvent(event);
};