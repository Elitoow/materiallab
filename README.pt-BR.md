# MaterialLab

**Ferramenta no navegador para inspecionar, visualizar e comparar materiais PBR no desenvolvimento de jogos.**

> **Playground ao vivo:** [https://elitoow.github.io/materiallab/](https://elitoow.github.io/materiallab/) — publicado no GitHub Pages.

MaterialLab é uma ferramenta experimental que funciona offline após a instalação local. Compara dois materiais PBR configurados de forma independente, lado a lado. As imagens selecionadas são processadas no navegador; o servidor local não possui endpoint de upload e a aplicação não faz requisições externas.

## Executar localmente

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```powershell
npm ci
npm run dev
```

Abra o endereço de loopback informado pelo Vite. Para servir a build estática, execute `npm run build` e depois `npm run serve`, ou use `start_materiallab.bat` no Windows.

## Recursos

- Importação local de mapas base color, normal tangente, roughness, metallic e ambient occlusion.
- Comparação de dois materiais independentes em esfera, cubo ou plano com câmera e iluminação sincronizadas.
- Inspeção dos mapas, dimensões, canais de origem, espaço de cor, ausências e incompatibilidades de resolução.
- Seis exemplos procedurais determinísticos: metal, madeira, concreto, asfalto, tijolo e plástico. Os mapas são gerados localmente.
- Mapas ORM empacotados com convenção explícita: **R = ambient occlusion, G = roughness, B = metallic**. Mapas individuais têm precedência sobre o canal correspondente.
- Exportação JSON das configurações e dos diagnósticos. As configurações não incorporam os bytes das texturas; elas devem ser selecionadas novamente após importar.
- Nenhum endpoint de upload, telemetria ou serviço externo.

## Compatibilidade e limites

- Entradas suportadas: PNG e JPEG. SVG, TIFF, EXR, KTX, UDIM, arquivos em camadas e outros formatos não são suportados.
- Mapas normais devem ser tangent-space. Conversão de height para normal não está implementada.
- A visualização usa Three.js `MeshStandardMaterial`. Não é um validador completo de glTF nem um exportador de materiais para Unity, Blender ou Unreal.
- Displacement, transmission, clearcoat, anisotropy, subsurface scattering e shader graphs não são implementados.
- Limites: 32 MiB por imagem, 4096 px por dimensão e 8.388.608 pixels agregados entre os mapas carregados.
- A estimativa de memória GPU não garante o valor realmente alocado pelo navegador ou driver.
- Disponibilidade do WebGL e aparência dependem do navegador, GPU e driver.

## Desenvolvimento e validação

```powershell
npm test
npm run test:browser
npm run build:pages
```

Os testes de navegador usam Playwright/Chromium e a build estática. Capturas e documentação pública estão em `captures/` e `docs/`; os relatórios privados de auditoria ficam fora do pacote de release.

## Histórico do projeto

- **Publicação:** repositório criado em 2026-12-06.
- **Linha de origem:** As datas originais de desenvolvimento não foram verificadas; a data de criação do repositório é a única data verificada.
- **Último push verificado:** 2026-12-16. Estado: experimental.
- **Desenvolvimento e uso de IA:** A maior parte do código foi gerada com assistentes de IA (incluindo Codex, ChatGPT e Claude) sob a direção do autor; algumas partes foram escritas pelo autor. Não se reivindica autoria linha a linha. Contribuição do autor: requisitos, direção técnica, conhecimento do domínio, testes, avaliação de qualidade, integração e decisões.

## Dependências e licença

O código próprio do MaterialLab e os exemplos sintéticos originais são licenciados sob MIT em `LICENSE`, conforme autorização do proprietário do projeto. Pacotes de terceiros permanecem sob suas próprias licenças e avisos; consulte `THIRD_PARTY_NOTICES.md`, `licenses/THREE-MIT.txt` e `docs/LICENSING.md`. A auditoria privada de procedência e licenciamento não faz parte do pacote de publicação. A release `v0.1.0-experimental` foi publicada a partir do commit aprovado `927ad6d6ef5edf53c833bc8d978638bd866384ae`.
