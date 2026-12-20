# ❄️ HeatWave — Connecting Generosity with Warmth

**A technology-driven winter relief coordination platform connecting donors, volunteers, and shelters to deliver essential winter supplies to people who need them.**

[![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Language-3178C6?logo=typescript)](https://www.typescriptlang.org/)
[![AWS Amplify](https://img.shields.io/badge/AWS-Amplify_Gen_2-FF9900?logo=awsamplify)](https://docs.amplify.aws/)
[![Amazon DynamoDB](https://img.shields.io/badge/AWS-DynamoDB-4053D6?logo=amazondynamodb)](https://aws.amazon.com/dynamodb/)
[![AWS Lambda](https://img.shields.io/badge/AWS-Lambda-FF9900?logo=awslambda)](https://aws.amazon.com/lambda/)

---

## Overview

Every winter, thousands of usable blankets, jackets, sweaters, and other essential items are donated by people willing to help. However, getting those donations to the people who actually need them is not always straightforward.

Donations can remain uncollected, shelters may struggle to communicate their requirements, and volunteers often lack a centralized way to coordinate pickups and deliveries.

**HeatWave aims to bridge this gap.**

HeatWave is a winter relief coordination platform designed to streamline the journey of donated winter essentials—from the donor to the volunteer, and ultimately to the shelter.

The platform provides dedicated experiences for donors, volunteers, shelters, and administrators, bringing donation management, inventory coordination, reservation handling, pickup verification, delivery tracking, and rewards into one connected system.

Our goal is simple:

> No usable winter donation should remain stranded when someone, somewhere, needs warmth.

---

## Problem Statement

Winter relief efforts often face several operational challenges:

- **Disconnected coordination:** Donors, volunteers, and shelters frequently operate independently.
- **Untracked donations:** It can be difficult to know which donations have been collected, inspected, or delivered.
- **Inventory uncertainty:** Shelters may not have accurate information about available supplies.
- **Logistical inefficiencies:** Volunteers need a reliable way to manage pickups and deliveries.
- **Resource wastage:** Usable winter essentials may remain unused while other locations experience shortages.
- **Limited transparency:** Contributors may not know what happened to the items they donated.

HeatWave addresses these challenges through a centralized digital coordination system.

---

## Our Solution

HeatWave introduces a role-based platform with four primary user categories.

### 1. Donors

Donors can:

- Register and sign in.
- Submit information about winter essentials they wish to donate.
- Specify item details and condition.
- Track donation-related activity through their dashboard.
- Contribute to a coordinated winter relief network.

### 2. Volunteers

Volunteers help bridge the gap between collection points and shelters.

Designed capabilities include:

- Viewing available donation opportunities.
- Claiming pickup assignments.
- Managing pickup progress.
- Verifying collection through OTP-based workflows.
- Inspecting collected items.
- Coordinating deliveries to shelters.

### 3. Shelters

Shelters are intended to participate in inventory and supply coordination.

Designed capabilities include:

- Reserving available inventory.
- Confirming or rejecting reservations.
- Tracking delivery progress.
- Receiving supplies through coordinated delivery workflows.

**Note:** A dedicated Shelter data model and complete shelter-management API are not currently implemented in the backend.

### 4. Administrators

The administrative role is intended to provide oversight of the platform, user activities, and relief operations.

Administrative functionality is subject to the backend operations and permissions currently implemented.

---

## Key Features

| Feature | Description |
|---|---|
| Role-based dashboards | Separate experiences for donors, volunteers, shelters, and administrators. |
| Donation registration | Register winter essentials and their details. |
| Pickup coordination | Allow volunteers to claim and process pickup assignments. |
| OTP verification | Add verification steps to collection and delivery workflows. |
| Inventory management | Maintain inventory through server-side reservation and delivery operations. |
| Inventory reservations | Reserve available supplies while protecting against conflicting requests. |
| Delivery tracking | Manage delivery lifecycle transitions. |
| Rewards system | Support donation-related reward processing. |
| Authentication | Use Amazon Cognito for identity and access management. |

---

## Technology Stack

HeatWave uses a modern frontend and an AWS serverless backend.

### Frontend

| Technology | Purpose |
|---|---|
| React | Component-based user interface |
| TypeScript | Type safety and maintainability |
| Vite | Development server and production build |
| CSS | Styling and responsive interface |

### Backend and Cloud Infrastructure

| AWS Service | Purpose |
|---|---|
| AWS Amplify Gen 2 | Backend infrastructure definition and deployment |
| Amazon Cognito | User authentication and identity management |
| Amazon DynamoDB | Persistent application data storage |
| AWS Lambda | Serverless business logic and workflow processing |
| Amazon API Gateway | REST API endpoints |
| AWS IAM | Resource permissions and access control |

### Development Libraries and Tools

- AWS SDK for JavaScript v3
- TypeScript
- Node.js
- npm
- Git and GitHub

---

## System Architecture

HeatWave follows a serverless architecture in which the React frontend communicates with authenticated AWS API Gateway endpoints. API Gateway routes requests to dedicated Lambda function groups, which interact with DynamoDB.

```mermaid
flowchart TD
    A[React + TypeScript Frontend] --> B[Amazon Cognito]
    A --> C[Amazon API Gateway]
    C --> D[Donation Matching Lambda]
    C --> E[Inventory Reservation Lambda]
    C --> F[Delivery Confirmation Lambda]
    C --> G[Rewards Processor Lambda]
    D --> H[(Amazon DynamoDB)]
    E --> H
    F --> H
    G --> H
```

### Backend Function Groups

The backend is divided into four principal Lambda function groups.

**1. Donation Matching**

Responsible for donation-related operations and pickup workflows.

**2. Inventory Reservation**

Handles inventory reservation, confirmation, and rejection workflows.

**3. Delivery Confirmation**

Manages delivery-related state transitions and verification workflows.

**4. Rewards Processor**

Handles donation-related reward processing and points allocation.

This modular approach separates business responsibilities and makes individual workflows easier to maintain.

---

## Core Application Workflows

### Donation and Collection Workflow

```mermaid
flowchart TD
    A[Donor registers donation] --> B[Donation Matching]
    B --> C[Volunteer claims pickup]
    C --> D[Pickup coordination]
    D --> E[OTP verification]
    E --> F[Item inspection]
    F --> G[Inventory credited to shelter]
```

### Inventory Reservation Workflow

```mermaid
flowchart TD
    A[Shelter requests supplies] --> B[Inventory Reservation]
    B --> C{Stock available?}
    C -->|Yes| D[Reserve inventory]
    C -->|No| E[Reject reservation]
    D --> F{Shelter decision}
    F -->|Confirm| G[Reservation confirmed]
    F -->|Reject| H[Reserved stock released]
```

### Delivery Workflow

```mermaid
flowchart TD
    A[Delivery dispatched] --> B[Volunteer assigned]
    B --> C[Delivery marked en route]
    C --> D[Arrival confirmation]
    D --> E[OTP verification]
    E --> F[Delivery completion]
    F --> G[Inventory and reservation updated]
```

---

## Security and Data Integrity

Security and data consistency are important because multiple users may interact with the same donations and inventory records.

The backend incorporates the following measures:

- Amazon Cognito-based authentication.
- Role-based authorization for application operations.
- Server-side validation of sensitive workflow transitions.
- Ownership and affiliation checks.
- Conditional DynamoDB writes.
- Transactional inventory updates.
- OTP verification for collection and delivery workflows.
- Single-use OTP handling and failed-attempt restrictions.
- Idempotency protections for important operations.
- Restricted direct client mutations for sensitive data models.

### Inventory Consistency

Inventory reservations use conditional and transactional operations to prevent multiple concurrent requests from reserving the same available stock.

### Exactly-once Workflow Protection

Important operations, including pickup collection and reward processing, use deterministic identifiers and conditional transactions to reduce duplicate processing.

These protections are implemented in the backend source; their deployed behaviour must be verified against the live AWS environment.

---

## Project Structure

The repository is organized into separate frontend and backend applications.

```text
HeatWave/
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   └── dashboards/
│   │   ├── hooks/
│   │   ├── services/
│   │   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── donations/
│   │   │   ├── pickups/
│   │   │   ├── reservations/
│   │   │   ├── deliveries/
│   │   │   └── rewards/
│   │   ├── types/
│   │   └── ...
│   ├── .env.example
│   ├── BACKEND_INTEGRATION_MAP.md
│   └── package.json
│
├── backend/
│   ├── amplify/
│   │   ├── auth/
│   │   ├── data/
│   │   ├── functions/
│   │   └── backend.ts
│   ├── BACKEND_INTEGRATION_CONTRACT.md
│   └── package.json
│
└── README.md
```

*The structure above is representative; individual files and directories may evolve during development.*

---

## Getting Started

### Prerequisites

Before running HeatWave locally, make sure you have:

- Node.js installed.
- npm installed.
- Git installed.
- An AWS account for backend deployment.
- AWS credentials with the permissions required by the Amplify deployment.
- A configured Amplify Gen 2 environment.

### 1. Clone the repository

```bash
git clone <YOUR_GITHUB_REPOSITORY_URL>
cd HeatWave
```

### 2. Set up the frontend

```bash
cd frontend
npm install
```

Create a `.env` file in the frontend directory.

```env
VITE_HEATWAVE_API_BASE_URL=
```

Set this variable to the deployed API Gateway base URL when the backend is available.

For example:

```env
VITE_HEATWAVE_API_BASE_URL=https://YOUR_API_ID.execute-api.YOUR_REGION.amazonaws.com/YOUR_STAGE
```

Do not commit real credentials, tokens, or private environment configuration.

### 3. Run frontend validation

```bash
npm run lint
npm run build
```

### 4. Start the frontend development server

```bash
npm run dev
```

Open the local URL displayed by Vite in your browser.

### 5. Set up the backend

Open another terminal:

```bash
cd backend
npm install
```

Validate TypeScript:

```bash
npx tsc --noEmit
```

### 6. Configure AWS credentials

Authenticate with an appropriately permissioned AWS identity.

Verify the active account:

```bash
aws sts get-caller-identity
```

### 7. Deploy the Amplify backend

```bash
npx ampx sandbox
```

This provisions the configured backend resources in an Amplify sandbox environment, subject to successful AWS authentication and permissions.

After deployment, retrieve the generated Amplify outputs and the custom `heatwaveApiEndpoint` value.

Configure the frontend environment variable using the actual deployed API endpoint.


## REST API Structure

The backend exposes four primary REST API route groups.

| HTTP Method | Endpoint | Lambda Function Group |
|---|---|---|
| POST | `/donations` | Donation Matching |
| POST | `/reservations` | Inventory Reservation |
| POST | `/deliveries` | Delivery Confirmation |
| POST | `/rewards` | Rewards Processor |

Requests use authenticated Cognito tokens.

The API client sends requests using the following general structure:

```json
{
  "operation": "OperationName",
  "arguments": {
    "key": "value"
  }
}
```

The exact operation names and argument requirements are documented in:

- `frontend/BACKEND_INTEGRATION_MAP.md`
- `backend/BACKEND_INTEGRATION_CONTRACT.md`

These documents should be treated as the reference for frontend-backend integration.

## Current Implementation Status

HeatWave has completed substantial frontend and backend development. The frontend service layer has been connected to the implemented REST API contracts, and the frontend TypeScript validation and production build have passed.

The following distinction is important:

**Implemented in source code does not necessarily mean deployed and verified in a live AWS environment.**

| Component | Current Status |
|---|---|
| React frontend | Implemented |
| Role-based dashboard interfaces | Implemented |
| Frontend API service integration | Implemented |
| Amplify Gen 2 backend source | Implemented |
| Cognito authentication configuration | Implemented in backend configuration |
| DynamoDB data models | Implemented |
| Donation and pickup workflows | Implemented in backend source |
| Inventory reservation workflows | Implemented in backend source |
| Delivery workflows | Implemented in backend source |
| Rewards processing | Implemented in backend source |
| API Gateway REST API | Implemented in backend source |
| Frontend TypeScript validation | Passed |
| Frontend production build | Passed |
| AWS deployment | Pending verification |
| Live end-to-end testing | Pending verification |

### Known Limitations

Some frontend capabilities do not currently have corresponding backend operations.

These include:

- Donation cancellation and donation matching requests.
- Direct inventory quantity and urgency management.
- Dedicated shelter management operations.
- A dedicated Shelter data model.
- Complete shelter registration and profile-management workflows.

These operations should not be considered functional until their backend counterparts are implemented and tested.

## Future Scope

HeatWave is designed to grow beyond its initial implementation.

Potential future improvements include:

- Dedicated shelter onboarding and verification.
- Real-time inventory updates.
- Geolocation-based donation and shelter matching.
- Volunteer route optimization.
- Push notifications for pickup and delivery updates.
- Advanced administrative dashboards.
- Donation impact analytics.
- Expanded rewards and recognition mechanisms.
- Improved reporting and operational insights.
- Production monitoring and automated testing.

---

## Contributing

Contributions, suggestions, and improvements are welcome.

1. Fork the repository.
2. Create a feature branch.

```bash
git checkout -b feature/your-feature-name
```

3. Make your changes.
4. Run the relevant validation commands.
5. Commit your changes.

```bash
git commit -m "Add: describe your changes"
```

6. Push your branch.

```bash
git push origin feature/your-feature-name
```

7. Open a Pull Request.

Please keep the frontend integration map and backend integration contract updated when modifying API operations or data models.


## Team Contributions

HeatWave was developed collaboratively, with responsibilities divided across frontend and backend development.

### Frontend Development

- React and TypeScript application development.
- User interface and user experience.
- Role-based dashboards.
- Registration, login, and navigation interfaces.
- Responsive design and frontend service integration.

### Backend Development

- AWS Amplify Gen 2 infrastructure.
- Amazon DynamoDB data models.
- AWS Lambda business logic.
- Amazon Cognito authentication and authorization.
- API Gateway REST API configuration.
- Donation, pickup, reservation, delivery, and rewards workflows.
- OTP verification and inventory consistency.
- Backend security and frontend-backend integration contracts.


## Our Vision

We believe that technology should make meaningful acts of kindness easier to coordinate.

A donated blanket should not simply be recorded as a donation. It should reach someone who needs it.

A volunteer should not have to navigate disconnected systems to help.

A shelter should be able to communicate its requirements and receive the supplies it needs.

**HeatWave doesn't just help move blankets and jackets; it aims to connect generosity with genuine need, turning individual acts of kindness into coordinated community impact.**

**Built with ❤️ for a warmer tomorrow.**

*HeatWave — Every donation deserves a destination.*