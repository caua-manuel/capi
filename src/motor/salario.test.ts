import { describe, expect, it } from 'vitest';
import { dataDoSalario } from './salario';

describe('Dia do salário', () => {
  it('antes do dia, o próximo pagamento é neste mês e o último foi no mês passado', () => {
    expect(dataDoSalario('2026-12-03', 5)).toEqual({ proximo: '2026-12-05', ultimo: '2026-11-05', diasAteOProximo: 2, ehHoje: false });
  });

  it('depois do dia, o próximo pagamento é no mês seguinte', () => {
    expect(dataDoSalario('2026-12-10', 5)).toEqual({ proximo: '2027-01-05', ultimo: '2026-12-05', diasAteOProximo: 26, ehHoje: false });
  });

  it('no dia do salário, hoje é o Dia do pagamento', () => {
    expect(dataDoSalario('2026-12-05', 5)).toEqual({ proximo: '2026-12-05', ultimo: '2026-12-05', diasAteOProximo: 0, ehHoje: true });
  });

  it('dia 31 cai no último dia dos meses mais curtos', () => {
    expect(dataDoSalario('2027-02-10', 31).proximo).toBe('2027-02-28');
    expect(dataDoSalario('2027-03-01', 31).ultimo).toBe('2027-02-28');
  });
});
