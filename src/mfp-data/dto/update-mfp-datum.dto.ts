import { PartialType } from '@nestjs/mapped-types';
import { CreateMfpDatumDto } from './create-mfp-datum.dto';

export class UpdateMfpDatumDto extends PartialType(CreateMfpDatumDto) {}
