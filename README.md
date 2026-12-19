# ✦ Ana — companheira virtual

Criado por **[@taichixx](https://github.com/taichixx)**.

A Ana é uma companheira virtual com casa, rotina, memória, diário e sonhos. Ela conversa usando uma IA que roda **na sua própria rede de casa** (por exemplo, o Garlic LLM num PS4, ou qualquer servidor compatível com a API da OpenAI). Nada vai para a internet.

## O que ela faz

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

Veja a página de [**Releases**](https://github.com/taichixx/ana-companheira/releases):

- **Android:** baixe o `.apk`, abra no celular e permita "instalar apps desconhecidos".
- **Linux (PC):** baixe o `.zip`, descompacte e abra o arquivo `Ana`.

## Configurar a IA

1. Deixe o servidor de IA ligado na rede de casa (ex.: Garlic LLM no PS4, porta 8080).
2. Abra a Ana: ela procura o servidor sozinha. Se não achar, vá em **⚙ Configurações → Conexão com o PS4** e digite o IP.

Sem IA, a casa e os menus funcionam e ela responde com frases prontas.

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
