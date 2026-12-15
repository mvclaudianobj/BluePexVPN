# Registro de Alterações

Todas as alterações notáveis neste projeto serão documentadas neste arquivo.

O formato é baseado no [Keep a Changelog](https://keepachangelog.com/pt-BR/1.0.0/),
e este projeto adere ao [Versionamento Semântico](https://semver.org/lang/pt-BR/spec/v2.0.0.html).

---

## [0.2.0] - 15/12/2026 - beta

Promoção da 0.2.0-alpha validada em cliente (código do `8bfe5a3`, sem alterações funcionais) para beta, publicada no ciclo de atualização automática (`latest.yml` / `latest-linux.yml`).

Baseada no estado publicado da 0.1.9 (`2990aec`).

### 🪟 Windows

- `block-outside-dns` não é mais gravado no `.ovpn`; versões anteriores gravavam a diretiva e, sem privilégio de administrador, o OpenVPN encerrava com `Blocking DNS failed! / Exiting due to fatal error`. A linha é removida dos perfis existentes e a opção só é passada por linha de comando quando o app roda elevado
- Diagnóstico do ambiente a cada conexão: versão do OpenVPN e elevação registradas no log, com aviso ao usuário quando o OpenVPN é anterior a 2.6 ou o app está sem administrador
- Instalador atualiza o OpenVPN existente com o MSI embutido quando a versão instalada é anterior a 2.6 (antes qualquer versão instalada era mantida)
- Verificação de PID vivo independente do idioma do Windows (em pt-BR todo PID era considerado vivo)
- Desconexão usa `taskkill` em vez de `pkexec`/`sudo`
- "Logs da Conexão" lê do diretório real de logs (`%APPDATA%\bluepex-vpn\logs`)

### 🔵 Azure / Entra ID

- Conexão usa o `.ovpn` do perfil Azure selecionado, não o caminho global do `config.json`
- Renovação do `short_id` obtém token novo via MSAL silencioso (o token original expira em ~1h)
- Arquivo de credenciais movido de `/tmp/openvpn_auth.txt` para o diretório do usuário, criado com permissão `0600`
- Reconexão automática Azure funcional (antes emitia um evento sem listener e nada acontecia)
- Detecção de conexão estabelecida não aceita mais o padrão genérico `Connected`

### 🩺 Health-check do túnel

- Regex do gateway corrigido (`/vias+([d.]+)/` → `/via\s+(...)/`)
- Gateway da VPN passa a ser o teste decisivo: não há mais falso "túnel caiu" em VPN split-tunnel
- Queda declarada somente após 3 falhas consecutivas e sem execuções sobrepostas
- Ao declarar queda, o processo OpenVPN é encerrado (antes ficava rodando e bloqueava nova conexão)
- Intervalos mínimos: verificação 15s, renovação de chave 5 min

### 🔁 Reconexão / Kill Switch

- Contador de tentativas zera após reconexão bem-sucedida
- Kill switch é removido (com `await`) antes de iniciar o OpenVPN, evitando bloquear o próprio handshake

### 🧪 Ajustes durante os testes

- 26/11/2026: se o encerramento automático do OpenVPN falhar (health-check), a tela não marca mais a VPN como desconectada com o túnel ativo; mantém o estado conectado e orienta a usar Desconectar
- 01/12/2026: versão do OpenVPN reconhecida em builds sem patch (ex.: `2.7_rc2`; antes registrava `unknown`)
- 01/12/2026: certificado do servidor que não confere com a CA do perfil (`VERIFY ERROR` / `certificate verify failed`) encerra a tentativa na hora com orientação para reexportar o `.ovpn`, em vez de aguardar o timeout de 60s
- 02/12/2026: Azure não derruba mais a VPN no `Inactivity timeout (--ping-restart)`. Antes o app encerrava o OpenVPN e suprimia a reconexão ("Conexão encerrada pelo servidor. Reconecte."). Agora há janela de 90s para o OpenVPN se restabelecer sozinho (`AZURE_RESTART_RECOVERED`); sem recuperação, o app reconecta automaticamente reaproveitando o `short_id` (`AZURE_RESTART_FAILED` + reconexão). `AUTH_FAILED` no reinício força a renovação do `short_id` antes de reconectar
- 02/12/2026: OpenVPN Azure com `--auth-nocache`; a renovação do `short_id` regrava o arquivo de credencial (`AUTH_FILE_REFRESHED`), então reautenticações do processo em execução usam o `short_id` atual
- 03/12/2026: intervalo padrão de renovação do `short_id` passa de 8h para 7 dias quando não configurado em Avançado, enquanto a queda observada na renovação periódica é investigada; o valor configurado manualmente continua valendo
- 11/12/2026: Windows sem administrador passa a conectar pelo serviço interativo do OpenVPN (`OpenVPNServiceInteractive`), que aplica endereço IP, gateway e rotas do perfil em nome do usuário e os remove ao desconectar; antes o túnel podia subir sem criar as rotas. Validado na VM com a conta padrão `joao`, sem executar o BluePex VPN como administrador. A saída do OpenVPN é lida do `--log` e a desconexão é feita pelo management (encerramento limpo). O instalador configura `ovpn_admin_group` do OpenVPN como `BUILTIN\Usuários` (resolvido pelo SID, independe do idioma) e reinicia o serviço. Com administrador nada muda
- 02/12/2026: validado no Windows 10 (VM) derrubando o link de rede: queda curta recuperou sozinha; queda longa reconectou pelo app sem novo login
- 14/12/2026: “Conexão restabelecida.” passa a ser apresentada como sucesso em verde por cinco segundos e some automaticamente; um temporizador antigo não oculta mensagens novas. Validado no Windows 10 após interrupção de rede, com OpenVPN e rotas ativos após a recuperação

### 📦 Publicação

- 01/12/2026: artefatos de teste em https://wsutm.bluepex.com/bluepexvpn/ (aba Alpha), build de `9cf3cf2`. Alpha fora do `latest*.yml`: instalação apenas manual
  - `BluePex.VPN.Setup.0.2.0-alpha.exe` — `5c658419dc081c6693790dcc2d9ca867e96ed9cf658ee615b9209a39c9cfd8f3`
  - `bluepex-vpn-0.2.0-alpha.AppImage` — `38a1826e21c81bb33a6cd247e3ad1fce719803f5ce7fc7e1a76262719e0ffc9d`
  - `bluepex-vpn_0.2.0-alpha_amd64.deb` — `1b6f34cac62a563ef9e16f52e5838c6a4aeb73a4e971b7fb8609eed2b072a7a3`
  - `bluepex-vpn-0.2.0-alpha.x86_64.rpm` — `f40d3d6a0bf9997f4f6f13093e51ce61b6906f55619de1cfb0ed0931518a25ef`
- 02/12/2026: artefatos substituídos pelo build de `633d1a3` (build Windows 02/12/2026 10:13)
  - `BluePex.VPN.Setup.0.2.0-alpha.exe` — `b57905a3123fe5ac4ed009e50ba2cf16f7398f171a6c19dcdbce1b11878ec3b9`
  - `bluepex-vpn-0.2.0-alpha.AppImage` — `5edf40a1aae5526be499c2431ca71d983d7a957d2b52d8c66ba48c503dd041cb`
  - `bluepex-vpn_0.2.0-alpha_amd64.deb` — `9d46cefd4ce995e6a32d08e662d89e5832f07b9241c1a059620159c4849ff423`
  - `bluepex-vpn-0.2.0-alpha.x86_64.rpm` — `6e993e021c07f5c6caf57b0cc91c65be7bb54c533828bbd218232c22b5883202`
- 14/12/2026: artefatos substituídos pelo build de `8bfe5a3` (Windows compilado na VM em 14/12/2026 14:44); publicação manual na aba Alpha, sem alterar `latest.yml` ou `latest-linux.yml`
  - `BluePex.VPN.Setup.0.2.0-alpha.exe` — `70539a302090f60234fc7bf48a44c29a6befd73002b8c5c05c23c43e3496fb90`
  - `bluepex-vpn-0.2.0-alpha.AppImage` — `7e1c0c677b3a9e14329ee24c507581318a5eb097cbf1cd22f7e8d66c22e580b8`
  - `bluepex-vpn_0.2.0-alpha_amd64.deb` — `d0c0d45aa75021b7f4272d621c4a3ce520066d1bc471bdb363664e52a81f3083`
  - `bluepex-vpn-0.2.0-alpha.x86_64.rpm` — `bfe17a5245786758114020705d7bfa159581b622ccebcde8c750a12972746536`

---

## [0.1.8] - beta

### 📂 Importação de Perfis `.ovpn`

- Filtro de arquivo adicionado ao diálogo de seleção: somente arquivos `.ovpn` são exibidos
- Validação de extensão case-insensitive (`.ovpn` e `.OVPN`) no processo principal, antes e durante o salvamento
- Validação de existência e tipo de arquivo regular antes de processar
- Validação mínima de conteúdo: exige ao menos `remote` e diretiva/bloco `ca` (externo ou inline)
- Geração de nome do perfil corrigida para usar `path.parse().name`, evitando problema com `.OVPN` maiúsculo
- Mensagens de erro específicas para tipo de arquivo inválido exibidas dentro do modal de configurações

### 📋 Perfis de Arquivo Único / OpenVPN Connect (blocos inline)

- Suporte explícito a perfis com certificados e chaves embutidas no mesmo arquivo (blocos `<ca>`, `<cert>`, `<key>`, `<tls-auth>`, `<tls-crypt>`)
- Parser de blocos inline adicionado: detecta abertura/fechamento via `<tag>` / `</tag>`
- Conteúdo dentro de blocos inline preservado literalmente: sem `trim()` destrutivo, sem remoção de linhas vazias, sem processamento de diretivas externas
- `auth-user-pass` removido/substituído somente fora de blocos inline
- Remoção global de linhas em branco eliminada: arquivo processado mantém estrutura original com `join('\n')`
- Validação ajustada para aceitar `<ca>` inline além de `ca arquivo`
- Validação aceita perfis com `setenv CLIENT_CERT 0` sem exigir `<cert>`/`<key>`
- Reconhecimento de diretivas corrigido para não confundir `key` com `key-direction` e `remote` com `remote-cert-tls`
- Parsing de caminhos externos melhorado para suportar aspas e espaços
- Logs de processamento reduzidos: não imprime mais conteúdo bruto do `.ovpn`; registra apenas metadados (caminho, linhas, tamanho)

### 🔵 Perfis Azure / Entra ID

- Validação de tags `#AZURE:` adicionada ao salvar perfil Azure: arquivo sem nenhuma tag `#AZURE:` é rejeitado com mensagem clara
- Aviso informativo para tags parcialmente ausentes (`client_id`, `tenant_id`, `scope`, `server_api`)
- Mensagem de erro de compatibilidade exibida diretamente no modal de configurações sem depender do status da tela principal

### 🖥️ Status no Modal de Configurações

- Área de status local adicionada ao modal de configurações (`#configStatus`)
- Mensagens de seleção, salvamento e erro exibidas dentro do modal, sem necessidade de fechá-lo
- Status local limpo automaticamente ao abrir e fechar o modal
- Estilos consistentes com o status global (`success`, `alert`)

### 🔒 Separação de Conexões BluePex vs. OpenVPN Avulsas

- Rastreamento de ownership de conexão adicionado: metadados `connectionOwner`, `connectionId`, `profileId`, `profileType`, `ovpnPath`, `authFilePath`, `startedAt`, `wrapperPid` persistidos no estado da aplicação
- Fechamento da janela, tray/sair, `before-quit` e `window-all-closed` bloqueiam somente para sessão BluePex rastreada; OpenVPN externo não trava mais o fechamento
- `killVPNConnection()` reescrita para matar somente o processo rastreado pelo BluePex; removidos comandos globais `pkill -x openvpn` e `taskkill /IM openvpn.exe`
- Verificação de desconexão revisada: sucesso não depende mais da ausência de todo e qualquer OpenVPN no sistema
- `check-vpn-status` e `load-app-state` consideram sessão ativa somente se o PID corresponder à conexão BluePex
- Validação de ownership via `/proc/<pid>/cmdline` (Linux): exige `--config` com caminho do `.ovpn` do BluePex
- Validação de ownership via PowerShell/CIM/WMI (Windows) quando disponível
- Compatibilidade com `pkexec`/`sudo`: busca processo `openvpn` real pelo caminho `--config` quando PID rastreado é wrapper
- Fallback conservador: se não for possível provar ownership, não assume que o processo pertence ao BluePex
- `hasAnyOpenVpnProcess()` mantido apenas para diagnóstico/log, sem papel em decisões de sessão ativa

---

## [0.1.8] - PLANEJADO (itens adiados para próxima versão)

### 🔀 RF012: Split Tunneling
- Permitir configurar rotas específicas por perfil `.ovpn` diretamente na interface

### 🍎 RNF011-012: Suporte macOS + ARM
- Testar e validar build para macOS 10.15+
- Suporte a arquitetura ARM (Apple Silicon / Linux ARM)

### 🧱 RNF021: Modularização do `main.js`
- Separar arquivo de ~3.000 linhas em módulos independentes: `vpn-manager`, `auth-manager`, `profile-manager`, `updater`
- Aplicar padrão de módulos CommonJS com interfaces claras entre processos

### ⚙️ CI/CD: GitHub Actions
- Criar workflow para build automático em push para branches `beta-*`
- Publicação automática de releases para GitHub Releases

### 🧹 Limpeza de Repositório
- Remover arquivos de debug commitados: `debug.js`, `debug.js.backup`, `index_backup.html`, `index_debug.html`
- Atualizar badge de versão no `README.md`

---

## [0.1.7] - PLANEJADO — Fase 2: Média Prioridade / Features

### 🔔 RF021/RNF016: Notificações de Sistema
- Implementar `Notification` API do Electron para eventos: conexão estabelecida, desconexão, erro e atualização disponível

### 📊 RF022-RF024: Monitoramento em Tempo Real
- Exibir velocidade de upload/download em tempo real no dashboard
- Contador de tráfego total consumido na sessão
- Timer de tempo de conexão ativo

### 📋 RF025: Histórico de Conexões
- Persistir e exibir log de sessões anteriores (perfil, duração, data, status)

### 🔒 RF011: Kill Switch
- Bloquear todo tráfego de rede fora da interface VPN quando a conexão cair
- Implementação via `iptables` (Linux) e `netsh` (Windows)

### 🛡️ RNF008: Proteção contra DNS Leak
- Forçar resolução DNS exclusivamente via interface VPN
- Validação automática de ausência de leak na tela de diagnósticos

---

## [0.1.6] - 2026-03-13

### 🐛 IS007: Ícones corrigidos no pacote `.deb`
- Substituídos todos os caminhos relativos de ícones no `index.html` pelo protocolo `local-resource://` de forma estática, garantindo carregamento correto no app empacotado
- Corrigido ícone inserido dinamicamente no `renderer.js` (botão de download de atualização)

### 🐛 IS006: Senha limpa ao trocar de perfil
- Campos de usuário, senha e "Lembrar credenciais" são zerados antes de carregar credenciais do novo perfil selecionado
- Perfis sem senha salva agora exibem campos vazios (sem vazamento do perfil anterior)

### 🐛 IS002: Falso estado "conectado" corrigido
- `load-app-state` agora valida o PID salvo via `process.kill(pid, 0)` e, no Linux, confirma que o processo é `openvpn` via `/proc/<pid>/comm`
- Se o PID não corresponde a processo ativo, `vpnPid` e `vpnConnected` são limpos e o arquivo `app_state.json` é persistido imediatamente

### 🐛 IS001: Tray icon corrigido no Linux
- Adicionada guarda contra criação dupla do tray (`tray.isDestroyed()`)
- No Linux, a criação do `Tray` é feita com delay de 500ms para evitar race condition com o `appindicator`
- Clique e double-clique no tray verificam se `mainWindow` existe antes de agir
- Todos os handlers do menu contextual do tray protegidos com verificação de `mainWindow`

### 🐛 IS003: Link de download do OpenVPN no Windows
- Quando o executável OpenVPN não é encontrado nos caminhos padrão nem via `where`, o renderer recebe evento `openvpn-not-found` com link direto para `openvpn.net/community-downloads/`
- Link clicável exibido na barra de status do app

### 🔐 IS004: Segurança de Credenciais
- `MASTER_PASSWORD` e `SALT` hardcoded removidos do `main.js`
- Chave de criptografia agora derivada do `machine-id` do sistema (Windows: registro `MachineGuid`; Linux: `/etc/machine-id`)
- Fallback seguro via hash SHA-256 do caminho de dados do app
- Compatibilidade retroativa: `decrypt()` tenta a nova chave primeiro e faz fallback para a chave legada, re-criptografando na próxima gravação

### 🔐 RF004: Logout com limpeza completa de sessão
- Implementado handler IPC `logout` que remove o token Azure em cache e limpa o `app_state.json` (PID, estado de conexão)
- Renderer recebe evento `session-cleared` e limpa campos de usuário/senha e estado de UI
- Exposto em `preload.js` como `window.electronAPI.logout()`

### 🔄 RF010: Reconexão automática com backoff exponencial
- Implementado `scheduleReconnect()` com até 3 tentativas, delay inicial de 5s e backoff exponencial (máx 60s)
- Reconexão disparada automaticamente quando VPN cai com `code !== 0` após conexão estabelecida
- Reconexão cancelada automaticamente quando usuário desconecta manualmente
- Renderer notificado via `vpn-reconnecting` (tentativa em andamento) e `vpn-reconnect-failed` (esgotado)

### 🔄 IS005: Auto-Update

- **Campo `repository` adicionado ao `package.json`**: O `electron-builder 26.x` requer o campo `repository` para gerar o arquivo `package-type` dentro do `.deb`, sem o qual o `electron-updater` não ativa o `DebUpdater` e o auto-update não funciona.
- **`checkForUpdates` aguarda evento real**: Corrigido retorno falso imediato que reportava "versão mais recente" sem verificar o GitHub.
- **`openExternal` exposto no `preload.js`**: Permite que o renderer abra URLs externas com segurança via `shell.openExternal`.

### 🔧 Correções de Conexão Entra ID (Azure AD)

- **Conexão OpenVPN Azure robusta**: O fluxo `connect-openvpn` foi refatorado para usar Promise explícita e só resolve após detecção real de túnel estabelecido (`Initialization Sequence Completed` / `CONNECTED,SUCCESS`), eliminando falso positivo por PID.
- **Timeout de conexão**: Adicionado timeout explícito de 60 segundos.
- **Diagnóstico de falhas ampliado**: Captura e classificação de erros de `stdout`/`stderr` com mensagens específicas para falha de sudo, permissão TUN/TAP e `AUTH_FAILED`.
- **Limpeza garantida do arquivo de auth**: O arquivo temporário de autenticação (`authPath`) é removido em todos os caminhos de encerramento.
- **Tratamento de desconexão ajustado**: `vpn-disconnected` não é disparado quando o processo cai antes de estabelecer túnel.
- **UPN real no auth-user-pass**: o cliente passou a enviar o usuário Entra ID real (`marcos@...`) em vez de `user` fixo, permitindo correlação correta no UTM.
- **`short_id` obrigatório no connect**: o `publish-token` agora persiste o `short_id` retornado pelo backend e o `connect-openvpn` exige esse valor para autenticação Entra ID.
- **Compatibilidade de resposta do backend**: suporte a formatos `short_id`, `shortID` e variantes em `data` na resposta da API de publish.
- **Reconexão manual corrigida**: ao clicar em desconectar, o app não exibe mais "conexão perdida/tentando reconectar" (reconexão automática suprimida para desconexão manual).
- **Elevação Linux no fluxo Azure**: fallback por estratégia (`direct` se root, `pkexec` com GUI, `sudo -n` como último recurso) para reduzir falhas de interação de senha.

### 🛡️ Correções de Sessão e Fechamento

- **Bloqueio reforçado de saída com VPN ativa**: Melhorada detecção de sessão ativa via `isVpnSessionActive()`.

### 🔐 Correção de Token Azure

- **Expiração do token corrigida**: Ajustado cálculo de `expires_at` para tratar todos os formatos possíveis do campo `expiresOn` retornado pelo MSAL: objeto `Date`, número Unix timestamp (segundos) ou ausência do campo (fallback de +1 hora).

---

## [0.1.5] - 2026-03-02

### 🔧 Correções de Bugs

- **Correção de Salvamento de Credenciais**: Corrigido bug onde senhas não eram salvas ao marcar "Lembrar credenciais". Agora o perfil é automaticamente selecionado após criação e o ID do perfil é corretamente utilizado para salvar/carregar credenciais.
- **Correção de Ícones no App Packaged**: Corrigido problema onde ícones do menu não carregavam no aplicativo compilado. Implementado protocolo customizado `local-resource://` para servir ícones corretamente tanto em desenvolvimento quanto em produção.
- **Correção de HTML Duplicado**: Removidas seções HTML duplicadas no `index.html` que causavam comportamento estranho na interface.
- **Correção de Event Listeners Duplicados**: Removida chamada duplicada de `setupEventListeners()` no `renderer.js` que podia causar múltiplas execuções de eventos.
- **Correção de Configuração Desktop**: Removida configuração `desktop` incompatível com `electron-builder 26.x`.

### ✅ Correções de Persistência e Estado

- **Persistência de senha corrigida**: Ajustado uso de chaves de estado (`selectedProfileId`/`selectedProfileType`) e removida gravação parcial inconsistente com `lastProfileId`.
- **Criptografia de credenciais corrigida**: Substituídas APIs inválidas de criptografia GCM por `createCipheriv`/`createDecipheriv` com AES-256-GCM, restaurando gravação/leitura de senha.
- **Estado do túnel VPN validado na inicialização**: A checagem passou a validar PID + processo OpenVPN real, evitando UI conectada com túnel já caído.
- **Bloqueio de fechamento com VPN ativa**: Fechamento da janela/aplicação agora é bloqueado enquanto houver túnel ativo, exigindo desconexão explícita.

### 🐛 Melhorias Técnicas

- Adicionado tratamento de erro mais robusto para salvar credenciais
- Adicionado logging para debug de problemas com credenciais
- Configurado `asarUnpack` para permitir acesso a recursos estáticos (ícones)
- Atualizado dependências npm (axios, msal-node, electron, electron-builder, electron-updater)

---

## [0.1.4] - 2026-01-15

### 🔒 Melhorias de Segurança
- **Criptografia Aprimorada de Credenciais**: Atualização de codificação Base64 para criptografia AES-256-GCM para senhas armazenadas
- **Migração Automática**: Migração perfeita de credenciais existentes para criptografia segura
- **Funções Criptográficas**: Implementadas utilitários adequados de criptografia/descriptografia usando módulo crypto do Node.js

### 🔧 Técnico
- **Arquitetura de Segurança**: Adicionado armazenamento seguro de credenciais com criptografia padrão da indústria
- **Compatibilidade Reversa**: Detecção automática e migração de credenciais Base64 legadas

---

## [0.1.3] - 2026-01-15

### 🎯 Novidades
- **Janela sem Frame**: Removida barra de menu do sistema e implementada barra de título customizada com marca BluePex VPN
- **Controle Unificado de Minimização**: Única opção "Minimizar" no menu que mantém ícones visíveis na barra de tarefas e no tray
- **Interface Limpa**: Removida opção duplicada de minimizar para tray para melhor UX

### 🐛 Correções
- **Conexão Windows**: Corrigida execução do OpenVPN removendo complexidade de elevação do PowerShell
- **Localização do Arquivo de Auth**: Alterado arquivo de autenticação do diretório temporário para diretório do perfil para melhor compatibilidade com Windows
- **UI do Modal de Atualização**: Removido texto de progresso indefinido que aparecia durante verificações de atualização
- **Comportamento de Minimização**: Garantida minimização correta para barra de tarefas em vez de ocultar imediatamente

### 📱 Melhorias de Plataforma
- **Windows**: Execução direta do OpenVPN sem verbo RunAs do PowerShell para melhor compatibilidade
- **Multiplataforma**: Melhorado tratamento de caminhos e permissões de arquivos para Windows
- **Debugging**: Logs aprimorados para melhor resolução de problemas no Windows

### 🔧 Técnico
- **Configurações Electron**: Otimizada configuração do BrowserWindow para design sem frame
- **Comunicações IPC**: Simplificadas operações de minimização entre processos main e renderer
- **Sistema de Arquivos**: Melhor tratamento de caminhos de arquivos e permissões no Windows
- **Configuração de Build**: Corrigido artifactName no NSIS para corresponder ao formato do nome do binário

---

## [0.1.2] - 2026-01-15

### Adicionado
- **Suporte a Domínios Windows**: Compatibilidade aprimorada com máquinas Windows ingressadas em domínio
- **Elevação Automática**: OpenVPN executa com privilégios de admin quando necessário no Windows
- **Controle de Nível de Execução**: Configurado explicitamente para não requerer privilégios de admin

### Corrigido
- **Problemas de Privilégios Admin**: App não solicita mais senha em máquinas de domínio
- **Execução OpenVPN**: Restaurada elevação adequada para conexões VPN no Windows
- **Gerenciamento de Processos**: Melhor tratamento de processos em background e visibilidade de janelas

### Alterado
- **Configuração do Instalador**: Adicionada configuração requestedExecutionLevel
- **Estratégia de Conexão**: Execução OpenVPN aprimorada no Windows com elevação PowerShell
- **Visibilidade de Processos**: Janelas PowerShell ocultas para experiência mais limpa

### Melhorias Técnicas
- **Segurança**: Separação adequada de privilégios entre app e processos VPN
- **Compatibilidade**: Melhor suporte para ambientes corporativos/domínio
- **Controle de Processos**: Passagem de argumentos e controle de execução aprimorados

---

## [0.1.1] - 2026-01-14

### Adicionado
- **Melhoria no Instalador Windows**: OpenVPN MSI incluído diretamente no instalador para instalação automática
- **Modal de Atualização Aprimorado**: Indicadores de fase mostrando status de download/instalação com feedback visual
- **Recursos do Modo Debug**: Simulação de progresso de atualização para testes em `index_debug.html`
- **Logs de Conexão**: Carregamento adequado via IPC com suporte multiplataforma
- **Logs da Aplicação**: Método `getRecentLogs` implementado para logging da aplicação
- **Mensagens User-Friendly**: Melhoria nas mensagens de estado vazio para logs com dicas úteis

### Corrigido
- **Instalação OpenVPN**: Problemas de bundling MSI no instalador NSIS Windows
- **Erros de Carregamento de Logs**: Resolução do erro "logger.getRecentLogs is not a function"
- **Exibição de Logs de Conexão**: Comunicação IPC corrigida para recuperação segura de logs
- **Progresso de Atualização**: Barra de progresso e transições de fase corrigidas
- **Mensagens de Erro**: Erros técnicos substituídos por orientações amigáveis ao usuário
- **Variáveis NSIS**: Variável de diretório temporário corrigida no script do instalador

### Alterado
- **Versão**: Atualizada para 0.1.1
- **Mensagens de Log**: Mais informativas e úteis quando não há logs disponíveis
- **Fluxo de Atualização**: Melhor feedback visual durante download e instalação

### Melhorias Técnicas
- **Segurança**: Acesso a arquivos de log movido do renderer para processo principal via IPC
- **Multiplataforma**: Tratamento aprimorado de diretórios de log para Windows e Linux
- **Processo de Build**: Instalador NSIS aprimorado com dependências incluídas
- **Tratamento de Erros**: Melhores mensagens de fallback para diversos cenários de falha

---

## [0.1.0] - 2025-12-18

### Adicionado
- Lançamento inicial do Cliente VPN BluePex
- Suporte à autenticação Azure AD
- Gerenciamento de conexões OpenVPN
- Gerenciamento de perfis de usuário
- Sistema básico de logging
- Aplicação desktop baseada em Electron
- Suporte para Windows e Linux
