# Turma Certa · Zum Recreação

App (PWA) da operação diária das colônias de férias: chamada, saída segura, contagem, ocorrências, avisos, programação, equipe e relatórios. Várias colônias rodam ao mesmo tempo; cada coordenador e cada monitor só vê a colônia em que foi convidado ou alocado.

Baseado no Turma Certa do piloto do Santa Dorotéia (João), adaptado para o Colégio Loyola (dez/2026).

## Publicar uma atualização
1. `npm install` (só na primeira vez)
2. `npm run build`
3. Copie a pasta `dist` para `docs` (substituindo) e mantenha o arquivo `docs/.nojekyll`
4. Faça commit e push na branch `main`. O GitHub Pages publica a pasta `/docs`.

## Firebase (projeto turma-certa-zum)
- Authentication: e-mail e senha.
- Firestore: São Paulo (southamerica-east1).
- Regras: o arquivo `firestore.rules` tem `ADMIN_EMAIL_AQUI` no lugar do e-mail de administrador (o repositório é público). Ao colar as regras no console do Firebase, troque pelo e-mail real.
- Testes das regras: `npm run test:rules` (emulador do Firebase).

## Dados das crianças
Nunca guarde CPF, RG ou número de documento de criança no app. O importador transforma qualquer número de documento escrito pelas famílias em "documento final 1234" (usado para conferir o documento na saída).
