import { IsInt, Min } from 'class-validator';

export class SelectConjuntoDto {
  @IsInt()
  @Min(1)
  conjuntoId!: number;
}

