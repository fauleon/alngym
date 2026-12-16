# Integração Amazfit Active 2 — iPhone

Situação em 16/12/2026: nenhuma sincronização de dados do relógio foi ativada. O painel em Perfil informa esse estado. O leitor Bluetooth experimental em navegadores compatíveis não é uma integração Zepp e não atende Safari/iPhone.

## Caminho iOS

Criar uma versão iOS com HealthKit, assinatura e permissões individuais. Ler apenas categorias autorizadas e efetivamente escritas pelo Zepp no Saúde. Validar no aparelho quais dados são exportados: frequência cardíaca, exercícios, energia, distância, passos e sono são candidatos, não capacidades já confirmadas para esta conta. Não prometer leitura ao vivo pelo Apple Saúde.

Preservar origem, unidade, horário e identificador dos registros. Sincronização incremental com deduplicação e tratamento de exclusões, revogação de consentimento e reconciliação de períodos. Dados externos não devem liberar exercícios nem alterar doses automaticamente. Exibir horário da última sincronização e distinguir ausência de dado de zero.

Dependências: ambiente macOS/Xcode, dispositivo físico, assinatura Apple e ponte nativa HealthKit. A PWA atual não lê HealthKit diretamente.

## Caminho Zepp oficial

A plataforma documenta atividades, treinos, sono, frequência cardíaca, HRV e SpO2, sujeitos ao dispositivo e às permissões aprovadas. Requer cadastro de parceiro, verificação da organização, aplicação registrada, escopos aprovados, Client ID/Secret e callbacks HTTPS públicos. Não solicitar senha Zepp nem guardar segredo no frontend.

Após aprovação: implementar OAuth com state e associação à conta autenticada; armazenamento seguro e revogação de tokens; recebimento de eventos autenticados; deduplicação; coleta dos arquivos FIT e normalização de unidades. Antes de baixar URLs de eventos, implementar proteção contra SSRF e limites de tamanho. Validar dados reais do Active 2 antes de anunciar suporte a cada métrica.

## Fontes consultadas

- https://devopen.zepp.com/docs/getting-started/introduction
- https://devopen.zepp.com/docs/getting-started/partner-onboarding
- https://developer.apple.com/documentation/healthkit

## Validação visual desta mudança

Build TypeScript/Vite/PWA aprovado. Teste existente do frontend aprovado. Layout preparado para 393 px, telas estreitas e desktop a partir de 900 px. Ainda falta inspeção visual no navegador e no iPhone físico; não considerar a validação de layout concluída apenas pelo build.
