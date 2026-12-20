# HeatWave Frontend

The React + TypeScript frontend for **HeatWave**, a winter relief coordination platform connecting donors, volunteers, and shelters.

## Tech Stack

- React
- TypeScript
- Vite
- CSS
- AWS Amplify integration

## Getting Started

### Prerequisites

- Node.js
- npm

### Installation

```bash
npm install
```

### Environment Configuration

Create a `.env` file in this directory:

```env
VITE_HEATWAVE_API_BASE_URL=
```

Set the variable to the deployed HeatWave API Gateway endpoint when available.

Do not commit private credentials or secret environment variables.

### Development

```bash
npm run dev
```

### Validation

```bash
npm run lint
npm run build
```

## Backend Integration

The frontend communicates with the HeatWave AWS backend through authenticated API services.

Refer to [`BACKEND_INTEGRATION_MAP.md`](./BACKEND_INTEGRATION_MAP.md) for API mappings, supported operations, and known limitations.

For the complete project architecture and setup instructions, see the [root README](../README.md).
