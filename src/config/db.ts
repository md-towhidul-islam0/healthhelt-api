// import { MongoClient } from 'mongodb';
// import 'dotenv/config';


// const mongoUri = process.env.MONGODB_URI?.trim();

// if (!mongoUri) {
//   throw new Error('MONGODB_URI environment variable is required');
// }

// const client = new MongoClient(mongoUri);

// export async function connectToMongoDB() {
//   try {
//     await client.connect();
//     console.log("You successfully connected to MongoDB!");
//     const { ensureVerificationIndexes } = await import(
//       "../models/verification/verification.model.js"
//     );
//     await ensureVerificationIndexes();
//     const { ensureBookingIndexes } = await import(
//       "../models/booking/booking.model.js"
//     );
//     await ensureBookingIndexes();
//     const { ensurePaymentIndexes } = await import(
//       "../models/payment/payment.model.js"
//     );
//     await ensurePaymentIndexes();
//     return client;
//   } catch (err) {
//     console.dir(err);
//   }
// }


// // const connectedClient = await connectToMongoDB();
// export const mongoClient = client;
// export const trainDatabase = client.db('HealthHelp');


import { MongoClient } from 'mongodb';
import 'dotenv/config';

const mongoUri = process.env.MONGODB_URI?.trim();

if (!mongoUri) {
  throw new Error('MONGODB_URI environment variable is required');
}

const client = new MongoClient(mongoUri);

let connectionPromise: Promise<MongoClient> | null = null;
let indexesPromise: Promise<void> | null = null;

export async function connectToMongoDB(): Promise<MongoClient> {
  try {
    // Connect only once per server instance
    if (!connectionPromise) {
      connectionPromise = client.connect().catch((err) => {
        connectionPromise = null;
        throw err;
      });
    }

    await connectionPromise;

    // Initialize indexes only once
    if (!indexesPromise) {
      indexesPromise = (async () => {
        const { ensureVerificationIndexes } = await import(
          '../models/verification/verification.model.js'
        );

        const { ensureBookingIndexes } = await import(
          '../models/booking/booking.model.js'
        );

        const { ensurePaymentIndexes } = await import(
          '../models/payment/payment.model.js'
        );

        await ensureVerificationIndexes();
        await ensureBookingIndexes();
        await ensurePaymentIndexes();
      })().catch((err) => {
        indexesPromise = null;
        throw err;
      });
    }

    await indexesPromise;

    console.log('MongoDB connected successfully');

    return client;
  } catch (err) {
    console.error('MongoDB connection error:', err);
    throw err;
  }
}

export const mongoClient = client;

export const trainDatabase = client.db('HealthHelp');

