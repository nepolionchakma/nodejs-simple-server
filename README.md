# Simple Express Server

A basic Express.js server with PostgreSQL database using Prisma ORM, featuring CRUD operations.

## Features

- Express.js web framework
- CORS enabled
- Environment variables with dotenv
- PostgreSQL database with Prisma ORM
- Basic CRUD operations for items
- Nodemon for development

## Installation

1. Install dependencies:

```bash
npm install
```

2. Set up your PostgreSQL database and update the `.env` file with your database credentials.

3. Generate Prisma client:

```bash
npx prisma generate
```

4. Run database migrations:

```bash
npx prisma migrate dev --name init
```

## Usage

### Development

```bash
npm run dev
```

### Production

```bash
npm start
```

## API Endpoints

### Items

- `GET /api/items` - Get all items
- `GET /api/items/:id` - Get item by ID
- `POST /api/items` - Create new item
  - Body: `{ "name": "string", "description": "string" }`
- `PUT /api/items/:id` - Update item
  - Body: `{ "name": "string", "description": "string" }`
- `DELETE /api/items/:id` - Delete item

### Health Check

- `GET /` - Server health check

## Environment Variables

Create a `.env` file with the following variables:

```
PORT=3000
DATABASE_URL="postgresql://username:password@localhost:5432/database_name"
```

## Project Structure

```
simple-server/
├── config/
│   └── database.js        # Prisma client configuration
├── controllers/
│   └── itemController.js  # Item CRUD operations
├── routes/
│   └── itemRoutes.js      # Item routes
├── prisma/
│   └── schema.prisma      # Prisma schema
├── .env                   # Environment variables
├── index.js               # Main server file
└── package.json           # Dependencies and scripts
```
