import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/** Global: các feature inject MailService mà không cần import module */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
