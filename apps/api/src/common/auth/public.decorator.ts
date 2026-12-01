import { SetMetadata } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '@ai-trading/contracts';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
