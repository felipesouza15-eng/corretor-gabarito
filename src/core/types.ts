/** Gabarito de uma prova/turma. */
export interface AnswerKey {
  id: string;
  name: string;
  /** turma / disciplina (livre) */
  group: string;
  /** nº de alternativas (2–5) */
  nA: number;
  /** alternativa correta por questão (0 = A; -1 = sem gabarito) */
  key: number[];
  /** valor de cada questão */
  val: number[];
  /** nota total informada */
  total: number;
  /** gabarito de exemplo (criado na 1ª abertura) */
  sample?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type QStatus = 'ok' | 'bad' | 'blank' | 'multi';

/** Correção registrada de um aluno. */
export interface ResultRecord {
  id: string;
  keyId: string;
  student: string;
  /** alternativas marcadas por questão */
  marked: number[][];
  status: QStatus[];
  hits: number;
  n: number;
  pts: number;
  /** soma dos valores no momento da correção */
  total: number;
  createdAt: number;
}
