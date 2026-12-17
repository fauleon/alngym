# Login, senha, equipes e privacidade

## Fluxo de acesso

1. Cadastro por e-mail e senha. Confirmar e-mail por link com validade; permitir reenvio controlado.
2. Login abre o próximo passo real: confirmação pendente, montagem de perfil ou agenda. Permitir colar senhas e usar gerenciadores.
3. “Esqueci minha senha” retorna a mesma resposta para e-mails cadastrados e desconhecidos. Token aleatório, curto em duração, de uso único. Depois da troca, revogar sessões anteriores e pedir novo login.
4. Tela de perfil lista dispositivos e oferece encerrar sessão neste aparelho ou em todos. Convites de profissionais são individuais, vinculados ao destinatário e expiram.
5. Preferir provedor de identidade gerenciado com suporte a senha, recuperação e MFA. Exigir MFA de contas profissionais e administrativas. Sessão web por cookie Secure, HttpOnly e SameSite; proteger mudanças de estado contra CSRF e limitar tentativas no servidor.

## Matriz de permissões

| Ação | Aluno | Profissional vinculado com atribuição adequada | Administrador de operação |
|---|---|---|---|
| Consultar e registrar sessão | Própria conta | Consultar pacientes vinculados conforme escopo | Sem acesso clínico padrão |
| Registrar orientação relatada | Sim, identificada como relato | Pode revisar e documentar | Não |
| Publicar restrição clínica ou rever pausa por alerta | Solicita revisão | Apenas perfil habilitado para esse ato | Não |
| Planejar exercícios e ajustar carga | Registra realizado dentro da política | Conforme escopo e respeitando restrições superiores | Não |
| Editar catálogo e mídias | Não | Editor nomeado propõe; revisor publica | Gerencia infraestrutura e papéis, sem aprovação clínica automática |
| Exportar dados e desvincular equipe | Própria conta | Somente conforme autorização e necessidade | Atendimento auditado por fluxo próprio |

Validar escopo no servidor por usuário, vínculo, organização quando aplicável e atribuição profissional. Revogação de vínculo remove imediatamente novas leituras e escritas da equipe. Uma checagem baseada apenas em esconder o botão falha no aceite.

## Privacidade por desenho

- Tratar sintomas, restrições e evolução como dados pessoais sensíveis. Antes do lançamento público, mapear finalidade, base legal apropriada para cada tratamento, prazo de retenção, operadores e procedimento de atendimento ao titular. A equipe jurídica valida o arranjo real.
- Pedir apenas dados usados na ficha. Altura, peso, foto de perfil e exames não são pré-requisitos técnicos para abrir a agenda. Evitar upload de laudos na V1 se a equipe só precisa da orientação escrita.
- Exibir ao aluno quem acessa seu plano e de onde veio uma autorização. Notificações na tela bloqueada usam texto neutro, como “Você tem uma atualização”.
- Proibir pixels de publicidade e gravação de sessões em telas clínicas. Não enviar nome, e-mail, sintoma, observação, token ou carga individual para ferramentas de telemetria. Auditar acessos privilegiados.
- Prover exportação, correção e solicitação de eliminação. Documentar os casos em que a retenção é necessária e os prazos de eliminação em réplicas e backups.

Referências: [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) e [Lei Geral de Proteção de Dados Pessoais](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).
