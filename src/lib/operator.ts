export const LEGAL_UPDATED = "12 декабря 2026";

export type OperatorDetails = {
  name: string;
  inn: string;
  address: string;
  email: string;
};

export function readOperator(env: NodeJS.ProcessEnv = process.env): OperatorDetails {
  return {
    name: env.OPERATOR_NAME?.trim() ?? "",
    inn: env.OPERATOR_INN?.trim() ?? "",
    address: env.OPERATOR_ADDRESS?.trim() ?? "",
    email: env.OPERATOR_EMAIL?.trim() ?? "",
  };
}

export function operatorReady(operator: OperatorDetails): boolean {
  return Boolean(operator.name && operator.inn && operator.address && operator.email);
}
