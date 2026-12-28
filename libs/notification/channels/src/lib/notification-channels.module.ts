import { Module } from '@nestjs/common';
import {
  EmailChannel,
  InAppChannel,
  PushChannel,
  SlackChannel,
  SmsChannel,
} from './channels.js';
import { ChannelRegistry } from './channel-registry.js';

@Module({
  providers: [
    EmailChannel,
    SmsChannel,
    PushChannel,
    InAppChannel,
    SlackChannel,
    ChannelRegistry,
  ],
  exports: [
    ChannelRegistry,
    EmailChannel,
    SmsChannel,
    PushChannel,
    InAppChannel,
    SlackChannel,
  ],
})
export class NotificationChannelsModule {}
