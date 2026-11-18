import { BadRequestException, PipeTransform } from '@nestjs/common';

export class IdPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (
      !/^[1-9]\d{0,18}$/.test(value) ||
      BigInt(value) > 9223372036854775807n
    ) {
      throw new BadRequestException('ID không hợp lệ');
    }
    return value;
  }
}
