import { ModeloCicloVida } from '@prisma/client';
import { IsEnum, IsInt, Min } from 'class-validator';

/** CU-14: POST /intentos/:id/simulacion/modelo */
export class ElegirModeloDto {
  @IsEnum(ModeloCicloVida)
  modelo: ModeloCicloVida;
}

/** CU-14: POST /intentos/:id/simulacion/decisiones */
export class RegistrarDecisionDto {
  /** Id de la decisión elegida, entre las que ofrece el turno actual. */
  @IsInt()
  @Min(1)
  decisionId: number;
}
