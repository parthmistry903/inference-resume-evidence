// SQS: two work queues, each with a dead-letter queue for messages that failed three times.
import { setTimeout as sleep } from 'node:timers/promises'
import { writeFile } from 'node:fs/promises'
import {
  ChangeMessageVisibilityCommand,
  CreateQueueCommand,
  DeleteMessageCommand,
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs'
import { QueueMessage } from '../../../shared/types.ts'
import { config } from '../config.ts'
import { log } from '../log.ts'

export type Queue = 'parse' | 'extract' | 'parse-dead' | 'extract-dead'

// `extend` hides the message for longer, for work that has to wait.
export type Handler = (applicationId: string, extend: (seconds: number) => Promise<unknown>) => Promise<void>

export const HIDDEN_SECONDS = 5 * 60
const KEEP_SECONDS = 14 * 24 * 60 * 60 // the SQS maximum; the default of 4 days could drop a waiting resume
const MAX_TRIES = 3
const RETRY_SECONDS = 10

// Without this option the SDK calls the host inside the queue URL, which is wrong inside Docker.
export const sqs = new SQSClient({ useQueueUrlAsEndpoint: false })

const nameOf = (queue: Queue) => `${config.AWS_NAME_PREFIX}-${queue}`

export async function createQueues() {
  for (const queue of ['parse', 'extract'] as const) {
    const dead = await createQueue(`${queue}-dead`, {})
    const { Attributes } = await sqs.send(
      new GetQueueAttributesCommand({ QueueUrl: dead, AttributeNames: ['QueueArn'] }),
    )
    const RedrivePolicy = JSON.stringify({ deadLetterTargetArn: Attributes!.QueueArn, maxReceiveCount: MAX_TRIES })
    await createQueue(queue, { RedrivePolicy })
  }
}

// Creating a queue that already exists with the same settings does nothing.
async function createQueue(queue: Queue, extra: Record<string, string>) {
  const Attributes = {
    VisibilityTimeout: String(HIDDEN_SECONDS),
    MessageRetentionPeriod: String(KEEP_SECONDS),
    ...extra,
  }
  const { QueueUrl } = await sqs.send(new CreateQueueCommand({ QueueName: nameOf(queue), Attributes }))
  return QueueUrl
}

const lookUpUrl = async (queue: Queue) =>
  (await sqs.send(new GetQueueUrlCommand({ QueueName: nameOf(queue) }))).QueueUrl!

export const pingQueues = () => lookUpUrl('parse')

const urls = new Map<Queue, string>()

export async function urlOf(queue: Queue) {
  const url = urls.get(queue) ?? (await lookUpUrl(queue))
  urls.set(queue, url)
  return url
}

export async function send(queue: Queue, applicationId: string) {
  const MessageBody = JSON.stringify(QueueMessage.parse({ applicationId }))
  await sqs.send(new SendMessageCommand({ QueueUrl: await urlOf(queue), MessageBody }))
}

// Receive one message, handle it, and delete it only after that worked.
// If the program dies on the way, SQS shows the message again after HIDDEN_SECONDS.
export async function handleNext(queue: Queue, handle: Handler) {
  const QueueUrl = await urlOf(queue)
  const { Messages } = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl, MaxNumberOfMessages: 1, WaitTimeSeconds: 20 }),
  )
  const message = Messages?.[0]
  if (!message) return

  const { ReceiptHandle } = message
  const hide = (seconds: number) =>
    sqs.send(new ChangeMessageVisibilityCommand({ QueueUrl, ReceiptHandle, VisibilityTimeout: seconds }))
  const { applicationId } = QueueMessage.parse(JSON.parse(message.Body!))
  try {
    await handle(applicationId, hide)
    await sqs.send(new DeleteMessageCommand({ QueueUrl, ReceiptHandle }))
  } catch (error) {
    log('message_failed', { queue, applicationId }, error)
    await hide(RETRY_SECONDS)
  }
}

// `ready` is awaited before each message is taken, for a program that sometimes has to stop.
export async function consume(queue: Queue, handle: Handler, ready?: () => Promise<void>) {
  log('listening', { queue })
  for (;;) {
    try {
      await ready?.()
      await handleNext(queue, handle)
      await writeFile('/tmp/alive', '') // the Docker health check looks at the age of this file
    } catch (error) {
      log('queue_unavailable', { queue }, error)
      await sleep(5000)
    }
  }
}
