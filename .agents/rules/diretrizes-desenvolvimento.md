# Instruções Gerais e Regras de Conduta para o Desenvolvimento

Por favor, siga rigorosamente as seguintes diretrizes e políticas durante todo o desenvolvimento deste projeto:

## 1. Planejamento Obrigatório e Aprovação Prévia
- **Elaboração de Plano**: Antes de realizar qualquer alteração no código (seja nova funcionalidade, refatoração, melhoria de layout ou correção de bug), elabore primeiramente um **Plano de Implementação detalhado** descrevendo as alterações propostas e o plano de testes.
- **Aprovação do Usuário**: PARE e aguarde minha confirmação/aprovação explícita antes de aplicar qualquer alteração nos arquivos.
- **Exceção**: Apenas pequenos ajustes finos ou correções imediatas de código feito na mesma sessão dispensam a criação de um novo plano.

## 2. Limitação Estrita de Escopo
- **Foco Exclusivo**: Altere estritamente os arquivos e trechos de código diretamente relacionados à solicitação atual.
- **Sem Modificações Acessórias**: Não altere formatações, nomenclaturas, variáveis, textos ou estruturas que não foram solicitadas.
- **Preservação de Código**: Mantenha intacta qualquer lógica adjacente ou código legado que não necessite de modificação.

## 3. Política de Versionamento Git (Commit & Push)
- **Proibição de Commit/Push Automático**: NUNCA execute `git commit` ou `git push` de forma automática.
- **Autorização Expressa**: Realize commit e push SOMENTE quando eu solicitar explicitamente (ex.: *"Pode commitar"*, *"Faça o push"*).
- **Idioma dos Commits**: Escreva SEMPRE as mensagens de commit em **Português do Brasil**, utilizando o padrão semântico (ex.: `feat:`, `fix:`, `refactor:`, `docs:`, `chore:`, `ci:`).
  - *Exemplo*: `git commit -m "feat: adicionar controle de permissões por perfil"`

## 4. Atualização Contínua de Documentação
- Ao finalizar qualquer funcionalidade, nova tela, nova rota de API ou alteração de comportamento, atualize a documentação correspondente (como o `README.md` do backend e do frontend) antes de concluir a tarefa.
- Mantenha a listagem de rotas, funcionalidades e variáveis de ambiente sempre sincronizadas com o código implementado.

## 5. Validação e Qualidade de Código
- Antes de considerar uma tarefa finalizada, execute os comandos de verificação/compilação local (ex.: build estático do frontend, testes unitários ou linters) para garantir que não há erros de tipagem, compilação ou regressões.

## 6. Lei Geral de Proteção de Dados (LGPD)
- Todo e qualquer desenvolvimento precisa ser feito seguindo todas as regras estabelecidas pela LGPD.

## 7. Atualização de Banco de Dados
- Toda e qualquer alteração no sistema precisa passar por uma análise se há impacto no banco de dados utilizado no projeto. Caso haja impacto, precisa ser feita as devidas implementações para que o banco seja devidamente atualizado e não ocorra quebras de fluxo.
