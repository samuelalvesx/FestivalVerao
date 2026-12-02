import { Global, Module } from '@nestjs/common';
import { LoginAttemptService } from './login-attempt.service';

@Global()
@Module({
  providers: [LoginAttemptService],
  exports: [LoginAttemptService],
})
export class SecurityModule {}
