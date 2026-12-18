// node test/score.test.js
const assert = require('assert');
const { pontuar } = require('../src/score.js');
const perfil = require('../exemplos/perfil.json');
const vaga = require('../exemplos/vaga.json');
let n = 0; const t = (nome, f) => { f(); n++; console.log('ok -', nome); };

t('pontua de 0 a 100 com critérios explicados', () => {
  const r = pontuar(vaga, perfil);
  assert.ok(r.total >= 0 && r.total <= 100);
  assert.equal(r.criterios.length, 8);
  assert.equal(r.travas.length, 0);
});
t('inglês fluente obrigatório vira trava e limita a nota em 59', () => {
  const r = pontuar({ ...vaga, ingles_fluente_obrigatorio: true }, perfil);
  assert.ok(r.travas.includes('Inglês fluente obrigatório'));
  assert.ok(r.total <= 59);
});
t('salário abaixo do mínimo vira trava', () => {
  const r = pontuar({ ...vaga, salario_min: 2000, salario_max: 2500 }, perfil);
  assert.ok(r.travas.includes('Salário informado abaixo do mínimo'));
});
t('requisito que o perfil não tem não pontua', () => {
  const r = pontuar(vaga, perfil);
  assert.equal(r.desejaveis.find(d => d.tag === 'kubernetes').nivel, 0);
});
console.log(n + ' testes passaram');
