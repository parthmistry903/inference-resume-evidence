// Loaded before a program to kill it at the worst moment: just before it sends its first message.
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs'

const send = SQSClient.prototype.send
SQSClient.prototype.send = function (command, ...rest) {
  if (command instanceof SendMessageCommand) process.kill(process.pid, 'SIGKILL')
  return send.call(this, command, ...rest)
}
