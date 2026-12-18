import { type ClientSchema, a, defineData } from "@aws-amplify/backend";

const schema = a.schema({
  // User Profile - extends Cognito user with role and profile info
  UserProfile: a
    .model({
      userId: a.id(),
      email: a.email(),
      role: a.enum(["DONOR", "VOLUNTEER", "SHELTER", "ADMIN"]),
      fullName: a.string(),
      phone: a.string(),
      address: a.string(),
      city: a.string(),
      state: a.string(),
      postalCode: a.string(),
      latitude: a.float(),
      longitude: a.float(),
      shelterName: a.string(),
      shelterCapacity: a.integer(),
      shelterContactPerson: a.string(),
      shelterContactPhone: a.string(),
      vehicleType: a.string(),
      vehicleCapacity: a.string(),
      availability: a.json(),
      totalDonations: a.integer(),
      rewardPoints: a.integer(),
      isActive: a.boolean(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Users can read and update their own profile (owner = Cognito sub = userId)
      allow.owner().to(["read", "update"]),
      // Authenticated users can create their profile on signup
      allow.authenticated().to(["create"]),
      // Admins can read all profiles
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
      // Volunteers and shelters can read basic profile info for coordination
      allow.groups(["VOLUNTEER", "SHELTER"]).to(["read"]),
    ]),

  // Donation - items donated by donors
  Donation: a
    .model({
      donorId: a.id(),
      donorName: a.string(),
      donorPhone: a.string(),
      donorAddress: a.string(),
      donorCity: a.string(),
      donorState: a.string(),
      donorPostalCode: a.string(),
      donorLatitude: a.float(),
      donorLongitude: a.float(),
      category: a.enum(["CLOTHING", "BLANKETS", "FOOTWEAR", "ACCESSORIES", "CHILDREN_WEAR", "OTHER"]),
      subCategory: a.string(),
      quantity: a.integer(),
      condition: a.enum(["NEW", "LIKE_NEW", "GOOD", "FAIR", "POOR"]),
      ageGroup: a.enum(["INFANT", "CHILD", "TEEN", "ADULT", "SENIOR", "ALL"]),
      size: a.string(),
      description: a.string(),
      status: a.enum(["PENDING", "AVAILABLE", "CLAIMED", "PICKED_UP", "INSPECTED", "IN_INVENTORY", "RESERVED", "DELIVERED", "COMPLETED", "CANCELLED"]),
      photos: a.string().array(),
      pickupInstructions: a.string(),
      preferredPickupDate: a.date(),
      preferredPickupTimeWindow: a.string(),
      claimedBy: a.id(),
      claimedAt: a.datetime(),
      pickedUpBy: a.id(),
      pickedUpAt: a.datetime(),
      actualQuantities: a.json(),
      inspectionNotes: a.string(),
      inspectionPhotos: a.string().array(),
      inspectedBy: a.id(),
      inspectedAt: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Donors own their donations (donorId = Cognito sub)
      allow.ownerDefinedIn("donorId").to(["read", "create", "update", "delete"]),
      // Volunteers can read donations for pickup assignment
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Volunteers can update status during pickup/inspection
      allow.groups(["VOLUNTEER"]).to(["update"]),
      // Shelters can read donations for inventory visibility
      allow.groups(["SHELTER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donorId"),
    ]),

  // Pickup - volunteer pickup assignments
  Pickup: a
    .model({
      donationId: a.id(),
      volunteerId: a.id(),
      volunteerName: a.string(),
      volunteerPhone: a.string(),
      status: a.enum(["ASSIGNED", "EN_ROUTE", "ARRIVED", "COLLECTED", "INSPECTION_COMPLETE", "CANCELLED"]),
      assignedAt: a.datetime(),
      startedAt: a.datetime(),
      arrivedAt: a.datetime(),
      collectedAt: a.datetime(),
      inspectionCompletedAt: a.datetime(),
      collectedQuantities: a.json(),
      acceptedQuantities: a.json(),
      rejectedQuantities: a.json(),
      rejectionReasons: a.string().array(),
      inspectionNotes: a.string(),
      inspectionPhotos: a.string().array(),
      otpCode: a.string(),
      otpExpiresAt: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Volunteers own their pickups (volunteerId = Cognito sub)
      allow.ownerDefinedIn("volunteerId").to(["read", "update"]),
      // Volunteers can create pickups (claim donations)
      allow.groups(["VOLUNTEER"]).to(["create"]),
      // Donors can read pickups for their donations
      allow.authenticated().to(["read"]), // Will filter by donationId.donorId in Lambda
      // Shelters can read pickups for inventory tracking
      allow.groups(["SHELTER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
    ]),

  // Inventory - items available at shelters
  Inventory: a
    .model({
      shelterId: a.id(),
      shelterName: a.string(),
      donationId: a.id(),
      category: a.enum(["CLOTHING", "BLANKETS", "FOOTWEAR", "ACCESSORIES", "CHILDREN_WEAR", "OTHER"]),
      subCategory: a.string(),
      condition: a.enum(["NEW", "LIKE_NEW", "GOOD", "FAIR", "POOR"]),
      ageGroup: a.enum(["INFANT", "CHILD", "TEEN", "ADULT", "SENIOR", "ALL"]),
      size: a.string(),
      totalQuantity: a.integer(),
      availableQuantity: a.integer(),
      reservedQuantity: a.integer(),
      unit: a.string(),
      location: a.string(),
      receivedAt: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Shelter owns their inventory (shelterId = Cognito sub)
      allow.ownerDefinedIn("shelterId").to(["read", "create", "update", "delete"]),
      // Other shelters can read inventory for reservation purposes
      allow.groups(["SHELTER"]).to(["read"]),
      // Volunteers can read inventory for delivery coordination
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
    ]),

  // Inventory Reservation - shelters reserve items for delivery
  InventoryReservation: a
    .model({
      inventoryId: a.id(),
      shelterId: a.id(),
      requestedByShelterId: a.id(),
      requestedByShelterName: a.string(),
      quantity: a.integer(),
      status: a.enum(["REQUESTED", "CONFIRMED", "DISPATCHED", "DELIVERED", "COMPLETED", "CANCELLED", "REJECTED"]),
      requestedAt: a.datetime(),
      confirmedAt: a.datetime(),
      dispatchedAt: a.datetime(),
      deliveredAt: a.datetime(),
      completedAt: a.datetime(),
      deliveryId: a.id(),
      otpCode: a.string(),
      otpExpiresAt: a.datetime(),
      notes: a.string(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Owning shelter (source) can read and update
      allow.ownerDefinedIn("shelterId").to(["read", "update"]),
      // Requesting shelter can read and create reservations
      allow.ownerDefinedIn("requestedByShelterId").to(["read", "create", "update"]),
      // Other shelters can read for visibility
      allow.groups(["SHELTER"]).to(["read"]),
      // Volunteers can read for delivery dispatch
      allow.groups(["VOLUNTEER"]).to(["read"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("inventoryId"),
      index("requestedByShelterId"),
    ]),

  // Delivery - tracks delivery of reserved inventory
  Delivery: a
    .model({
      reservationId: a.id(),
      inventoryId: a.id(),
      fromShelterId: a.id(),
      fromShelterName: a.string(),
      toShelterId: a.id(),
      toShelterName: a.string(),
      volunteerId: a.id(),
      volunteerName: a.string(),
      volunteerPhone: a.string(),
      quantity: a.integer(),
      status: a.enum(["DISPATCHED", "EN_ROUTE", "ARRIVED", "VERIFIED", "COMPLETED", "CANCELLED"]),
      dispatchedAt: a.datetime(),
      arrivedAt: a.datetime(),
      verifiedAt: a.datetime(),
      completedAt: a.datetime(),
      otpCode: a.string(),
      otpExpiresAt: a.datetime(),
      verificationPhotos: a.string().array(),
      verificationNotes: a.string(),
      gpsCoordinates: a.json(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Volunteer owns their delivery assignments
      allow.ownerDefinedIn("volunteerId").to(["read", "update"]),
      // Source shelter can read
      allow.ownerDefinedIn("fromShelterId").to(["read"]),
      // Destination shelter can read and update (confirm/complete)
      allow.ownerDefinedIn("toShelterId").to(["read", "update"]),
      // Volunteers can create deliveries (dispatch)
      allow.groups(["VOLUNTEER"]).to(["create"]),
      // Admins have full access
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("reservationId"),
      index("volunteerId"),
    ]),

  // Rewards - donor points awarded after verification
  Reward: a
    .model({
      donorId: a.id(),
      donationId: a.id(),
      points: a.integer(),
      reason: a.string(),
      awardedBy: a.id(),
      awardedAt: a.datetime(),
      status: a.enum(["PENDING", "AWARDED", "REVOKED"]),
    })
    .authorization((allow) => [
      // Donors can read their own rewards
      allow.ownerDefinedIn("donorId").to(["read"]),
      // ONLY ADMIN can create/update rewards (prevents self-award)
      allow.groups(["ADMIN"]).to(["read", "create", "update", "delete"]),
    ])
    .secondaryIndexes((index) => [
      index("donationId"),
      index("donorId"),
    ]),

  // Audit Event - immutable log of important events
  AuditEvent: a
    .model({
      eventType: a.enum([
        "DONATION_CREATED",
        "DONATION_STATUS_CHANGED",
        "PICKUP_CLAIMED",
        "PICKUP_STARTED",
        "PICKUP_COLLECTED",
        "DONATION_INSPECTED",
        "INVENTORY_CREATED",
        "INVENTORY_RESERVED",
        "INVENTORY_STATUS_CHANGED",
        "DELIVERY_DISPATCHED",
        "DELIVERY_VERIFIED",
        "DELIVERY_COMPLETED",
        "REWARD_AWARDED",
        "REWARD_REVOKED",
        "USER_ROLE_CHANGED",
      ]),
      entityId: a.id(),
      entityType: a.enum(["DONATION", "PICKUP", "INVENTORY", "INVENTORY_RESERVATION", "DELIVERY", "REWARD", "USER_PROFILE"]),
      userId: a.id(),
      userRole: a.string(),
      previousState: a.json(),
      newState: a.json(),
      metadata: a.json(),
      ipAddress: a.string(),
      userAgent: a.string(),
      timestamp: a.datetime(),
    })
    .authorization((allow) => [
      // ONLY ADMIN can read audit events (sensitive operational data)
      allow.groups(["ADMIN"]).to(["read"]),
      // System/backends write audit events via Lambda (no client create)
    ])
    .secondaryIndexes((index) => [
      index("entityId").sortKeys(["timestamp"]),
      index("userId").sortKeys(["timestamp"]),
      index("eventType").sortKeys(["timestamp"]),
    ]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
    apiKeyAuthorizationMode: {
      expiresInDays: 30,
    },
  },
});