# ✦ Sui no Life — sua companheira virtual

Criado por **[@taichixx](https://github.com/taichixx)**.

O Sui no Life é uma companheira virtual com casa, rotina, memória, diário e sonhos. **Você escolhe o nome dela** (o padrão é Ana). Ela conversa usando uma IA que roda **na sua própria rede de casa** (por exemplo, o Garlic LLM num PS4, ou qualquer servidor compatível com a API da OpenAI). Nada vai para a internet.

## O que ela faz

- **Do seu jeito:** escolha o nome da companheira ao criar o perfil (padrão: Ana). Dá para trocar depois em Configurações. Vários perfis no mesmo aparelho, cada um com a sua.
- **Conversa com memória:** lembra do que você conta, escreve um diário à noite e sonha.
- **Casa e cenas:** mapa da casa, cômodos, roupas, poses, 41 expressões e 27 cenários. O rosto muda conforme o que ela fala.
- **Rotina e vida própria:** faculdade, provas com nota, amigas, hobbies, clima e estações do ano.
- **Ela puxa assunto:** bom dia, fim da aula, boa noite, saudade. Quando vocês estão conversando, ela não interrompe; só sugere coisas ligadas ao assunto.
- **Agenda e encontros:** combine passeios pela conversa ou pela aba Agenda. Ela pode aceitar ou recusar.
- **Loja:** trabalhe para ganhar dinheiro e compre presentes, cada um com uma função.
- **Notificações e sons:** aviso de mensagem, chuva e música calma (tudo gerado no próprio app).
- **PC ⇄ celular:** no mesmo Wi-Fi, a Ana passa de um aparelho para o outro sozinha, criptografada.
- **Privacidade:** usuário e senha; os dados ficam só no aparelho, criptografados (AES-GCM 256, PBKDF2).

## Baixar

Veja a página de [**Releases**](https://github.com/taichixx/sui-no-life/releases):

- **Android:** baixe o `.apk`, abra no celular e permita "instalar apps desconhecidos".
- **Linux (PC):** baixe o `.zip`, descompacte e abra o arquivo `sui-no-life`.

## Configurar a IA

A Ana usa uma IA que roda **na sua casa** (sem internet, sem conta, sem mensalidade). Serve qualquer programa com a API da OpenAI:

| Programa | Onde roda | Porta | Como ligar |
|---|---|---|---|
| **LM Studio** (mais fácil) | PC | 1234 | Baixe um modelo, abra a aba **Developer** e ligue o servidor (*Start Server*). Para o celular achar o PC, ative **Serve on Local Network**. |
| **Ollama** | PC | 11434 | `ollama pull qwen2.5:7b`. Para o celular achar o PC, abra o Ollama com `OLLAMA_HOST=0.0.0.0`. |
| **KoboldCpp** | PC | 5001 | Abra com um modelo `.gguf`. |
| **llama.cpp** (`llama-server`) | PC | 8080 | `llama-server -m modelo.gguf --host 0.0.0.0`. |
| **Garlic LLM** | PS4 | 8080 | Abra o Garlic e espere o modelo carregar. |

Depois abra o Sui no Life: ele procura sozinho no próprio aparelho e na rede de casa. Se não achar, vá em **⚙ Configurações → Conexão com a IA** e digite o IP (use `127.0.0.1` se a IA estiver no mesmo PC). Lá também tem um passo a passo.

💡 Modelos de 7B a 9B que falam português funcionam bem (ex.: Qwen 2.5 7B). Modelo maior = respostas melhores, porém mais lentas.

Sem IA, a casa, a rotina e os menus funcionam e ela responde com frases prontas.

## Segurança e privacidade

- **Nada vai para a internet.** A Ana só conversa com a IA que você escolheu, na sua rede.
- **Perfis:** cada pessoa cria o seu perfil, com senha própria e a sua companheira (nome, conversas e progresso separados). A tela de entrada mostra só o usuário e o nome da companheira de cada perfil.
- **Usuário e senha:** os dados ficam só no aparelho, criptografados (AES-GCM 256, chave protegida pela senha com PBKDF2). A senha nunca é guardada. Se esquecer, use a chave de recuperação.
- **IA nova na rede:** a Ana só conecta sozinha numa IA do próprio aparelho ou num endereço que você já aprovou. Se achar outra, ela **pergunta antes**, porque as conversas vão para lá.
- **PC ⇄ celular:** tudo vai criptografado com o seu usuário e senha. Depois de várias senhas erradas seguidas, o PC bloqueia a sincronização por 15 minutos. Pedidos repetidos são recusados.
- **Android:** o app não permite depuração, e os dados não vão para o backup automático do Google.
- **Backup em arquivo** (Configurações → Backup): sai criptografado com a sua senha.

Achou um problema de segurança? Abra uma *issue* (sem colocar dados pessoais).

## Para desenvolvedores

```bash
npm install
npm start            # abre no PC (Electron)
npm run empacotar    # gera o programa do PC em dist/
npm run apk          # gera o APK (precisa de JDK 21 e Android SDK em ~/Android)
```

O app é HTML/CSS/JS puro em `www/`; `desktop/` é a janela do PC (Electron) e `android/` o projeto Capacitor.

## Licença

[GPL-3.0](LICENSE) — você pode usar, estudar e modificar, desde que mantenha os créditos ao criador (**@taichixx**) e publique o código das versões modificadas sob a mesma licença.
