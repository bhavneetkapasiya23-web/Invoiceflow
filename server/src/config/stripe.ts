import Stripe from 'stripe';
import { env } from './env';

export const stripeClient = env.stripeSecretKey
  ? new Stripe(env.stripeSecretKey)
  : null;
