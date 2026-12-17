/**
 * AWS implementations of trip storage, scheduling and email, plus local
 * stand-ins used when the AWS settings are not present (development).
 *
 *   TRIPS_TABLE          DynamoDB table name (DYNAMODB_ENDPOINT for DynamoDB Local)
 *   RECHECK_FUNCTION_ARN + SCHEDULER_ROLE_ARN  EventBridge Scheduler target
 *   SENDER_EMAIL         SES verified sender
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { CreateScheduleCommand, SchedulerClient } from '@aws-sdk/client-scheduler';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import type { Mailer, Scheduler, Trip, TripStore } from '../service/trips';

export function dynamoStore(table: string, endpoint?: string): TripStore {
  const doc = DynamoDBDocumentClient.from(new DynamoDBClient(endpoint ? { endpoint } : {}), {
    marshallOptions: { removeUndefinedValues: true },
  });
  return {
    async put(t) {
      await doc.send(new PutCommand({ TableName: table, Item: t }));
    },
    async get(id) {
      const r = await doc.send(new GetCommand({ TableName: table, Key: { id } }));
      return (r.Item as Trip | undefined) ?? null;
    },
  };
}

export function memoryStore(): TripStore {
  const m = new Map<string, Trip>();
  return {
    async put(t) {
      m.set(t.id, structuredClone(t));
    },
    async get(id) {
      const t = m.get(id);
      return t ? structuredClone(t) : null;
    },
  };
}

/** "2026-12-17T14:30:00" for EventBridge Scheduler's at() expressions (UTC). */
export function atExpression(epochS: number): string {
  return `at(${new Date(epochS * 1000).toISOString().slice(0, 19)})`;
}

export function eventBridgeScheduler(targetArn: string, roleArn: string): Scheduler {
  const client = new SchedulerClient({});
  return {
    async scheduleRecheck(tripId, atS, label) {
      await client.send(
        new CreateScheduleCommand({
          Name: `ww-${tripId}-${label}`.slice(0, 64),
          ScheduleExpression: atExpression(atS),
          ScheduleExpressionTimezone: 'UTC',
          FlexibleTimeWindow: { Mode: 'OFF' },
          ActionAfterCompletion: 'DELETE',
          Target: { Arn: targetArn, RoleArn: roleArn, Input: JSON.stringify({ tripId }) },
        }),
      );
    },
  };
}

export function logScheduler(): Scheduler {
  return {
    async scheduleRecheck(tripId, atS, label) {
      console.log(`[local scheduler] would re-check trip ${tripId} (${label}) at ${new Date(atS * 1000).toISOString()}`);
    },
  };
}

export function sesMailer(from: string): Mailer {
  const client = new SESv2Client({});
  return {
    async send(to, subject, text, html, headers) {
      await client.send(
        new SendEmailCommand({
          FromEmailAddress: from,
          Destination: { ToAddresses: [to] },
          Content: {
            Simple: {
              Subject: { Data: subject, Charset: 'UTF-8' },
              Body: { Text: { Data: text, Charset: 'UTF-8' }, Html: { Data: html, Charset: 'UTF-8' } },
              Headers: Object.entries(headers ?? {}).map(([Name, Value]) => ({ Name, Value })),
            },
          },
        }),
      );
    },
  };
}

export function logMailer(): Mailer {
  return {
    async send(to, subject, text) {
      console.log(`[local mail] to ${to}: ${subject}\n${text}\n`);
    },
  };
}
