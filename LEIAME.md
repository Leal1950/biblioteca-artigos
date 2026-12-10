# Biblioteca de Artigos

## Usar só no computador (sem configurar nada)

1. Abra `index.html` no Edge ou no Chrome.
2. Clique em ☁ → **Escolher pasta** e selecione (ou crie) uma pasta dentro do seu OneDrive.
3. O app grava `biblioteca.json` e a subpasta `pdfs` ali, e o OneDrive envia para a nuvem.

Se o navegador pedir a permissão de novo depois, clique em **⟳ Sincronizar**.

## Usar também no celular

O celular não abre pastas pelo navegador, então ele acessa o OneDrive com login da Microsoft.

### 1. Publicar o app
Envie os arquivos desta pasta para uma hospedagem com https (por exemplo, GitHub Pages).
Só o programa é publicado; seus artigos não vão junto. Anote o endereço, com a barra final:
`https://SEU-USUARIO.github.io/biblioteca/`

### 2. Registrar o app na Microsoft (uma vez)
1. Abra https://entra.microsoft.com → **Registros de aplicativo** → **Novo registro**.
2. Nome: `Biblioteca`.
3. Tipos de conta: **qualquer diretório organizacional e contas pessoais**.
4. URI de redirecionamento: plataforma **Aplicativo de página única (SPA)**, com o endereço do passo 1
   (exatamente como o navegador mostra).
5. Copie o **ID do aplicativo (cliente)**.

### 3. Conectar
No PC e no celular, abra o endereço publicado → ☁ → cole o ID → **Entrar com Microsoft**.
Os arquivos ficam em `OneDrive/Aplicativos/Biblioteca`.

Para instalar: no PC, ícone de instalar na barra de endereço do Edge/Chrome; no Android,
menu → **Instalar app**; no iPhone, Safari → Compartilhar → **Adicionar à Tela de Início**.

## O que saber
- **Ler e anotar** abre o PDF no leitor Margem. Marcações e notas ficam salvas com a referência e
  sincronizam junto. Para gerar um PDF com as marcações gravadas, use **Exportar** no leitor.
- Se o mesmo artigo for editado em dois aparelhos, vale a alteração mais recente.
- A Microsoft expira o login de apps desse tipo em cerca de 24 h; se aparecer
  "Não sincronizado", clique em **⟳ Sincronizar** ou entre de novo pelo ☁.
- No computador, use um só método: ou a pasta, ou o login. Se usar a pasta junto com o celular,
  escolha `OneDrive/Aplicativos/Biblioteca`.
