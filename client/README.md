# GenMeta: AI-Powered Image Metadata Generator

GenMeta is a full-stack application that automatically generates accurate titles, descriptions, and SEO-optimized keywords for images using advanced AI technology. The application consists of a TanStack Start frontend and a Node.js/Express backend.

## Project Structure

The project is organized into two main directories:

- **client**: TanStack Start (Vite + Nitro) frontend application
- **server**: Node.js/Express backend API

## Client (Frontend)

The client is built with:

- [TanStack Start](https://tanstack.com/start) - Full-stack React framework powered by TanStack Router, Vite, and Nitro
- [TanStack Query](https://tanstack.com/query) - Async state management and SSR query integration
- [React 19](https://react.dev/) - UI library
- [Tailwind CSS v4](https://tailwindcss.com/) - Utility-first CSS framework
- [Radix UI](https://www.radix-ui.com/) - Unstyled, accessible UI components

### Key Features

- Modern, responsive UI with dark/light mode
- Image upload and processing
- Metadata generation and editing
- Bulk operations for processing multiple images
- User authentication and role management
- Analytics dashboard

### Getting Started with Client

```bash
# Navigate to client directory
cd client

# Install dependencies
yarn install

# Start development server
yarn dev

# Typecheck & lint
yarn typecheck
yarn lint

# Build for production
yarn build

# Start production server
yarn start
```

Visit [http://localhost:3000](http://localhost:3000) to see the application.

## Server (Backend)

The server is built with:

- [Node.js](https://nodejs.org/) - JavaScript runtime
- [Express](https://expressjs.com/) - Web framework
- [MongoDB](https://www.mongodb.com/) - Database
- [Google Generative AI](https://ai.google.dev/) - AI for image analysis
- [AWS S3](https://aws.amazon.com/s3/) - Image storage

### Key Features

- RESTful API for image processing
- AI-powered image analysis and metadata generation
- User authentication with JWT
- File upload handling
- Image processing with Sharp and ExifTool
- S3 integration for image storage

### Getting Started with Server

```bash
# Navigate to server directory
cd server

# Install dependencies
yarn install

# Create environment file
cp .env.sample .env

# Configure environment variables
# Edit .env with your specific configuration

# Start development server
yarn dev

# Start production server
yarn start
```

## Environment Setup

### Client Environment Variables

Create a `.env.local` file in the client directory with:

```
# Public Client & SSR Environment Variables (Vite uses VITE_ prefix)
VITE_API_BASE_URL=http://localhost:5000/api/v1
VITE_APP_URL=http://localhost:3000

# Google Tag Manager (optional)
VITE_GTM_ID=

# Token Expiry Configuration (minutes / days)
VITE_ACCESS_TOKEN_EXPIRY=15
VITE_REFRESH_TOKEN_EXPIRY=30

# Optional Server-only Override (if backend URL differs inside private network)
# API_BASE_URL=http://localhost:5000/api/v1
```

**Note:** Copy `.env.example` to `.env.local` and update with your actual values. The `.env.local` file is ignored by git for security.

### Server Environment Variables

Create a `.env` file in the server directory with appropriate values for:

```
PORT=5000
MONGODB_URI=
JWT_SECRET=
GOOGLE_API_KEY=
```

## Desktop Application

GenMeta is also available as a desktop application for Windows. You can download the latest version from the website.

## License

This project is licensed under the MIT License.
