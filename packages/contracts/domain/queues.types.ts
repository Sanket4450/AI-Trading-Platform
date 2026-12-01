import { QUEUES } from './queues.constants.js';

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];
