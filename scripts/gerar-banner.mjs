// Desenha o card "Tecnologias" dentro de assets/banner.svg e salva em dist/banner.svg.
// Soma o tamanho dos arquivos de código de todos os repositórios públicos (sem forks).
import { mkdir, readFile, writeFile } from "node:fs/promises";

const USUARIO = process.env.GITHUB_REPOSITORY_OWNER ?? "Daniel-Bagatini";
const TOKEN = process.env.GITHUB_TOKEN;
const QUANTIDADE = 5;

// Pastas que não são código do projeto: ferramentas, dependências e arquivos gerados.
const PASTAS_IGNORADAS = new Set([
  ".claude", ".hallmark", ".mvn", ".idea", "node_modules", "vendor",
  "build", "dist", "target", "out", "nbproject", "docs",
]);

// Extensão -> [linguagem, cor usada pelo GitHub]
const LINGUAGENS = {
  java: ["Java", "#b07219"],
  ts: ["TypeScript", "#3178c6"],
  tsx: ["TypeScript", "#3178c6"],
  js: ["JavaScript", "#f1e05a"],
  jsx: ["JavaScript", "#f1e05a"],
  mjs: ["JavaScript", "#f1e05a"],
  cjs: ["JavaScript", "#f1e05a"],
  html: ["HTML", "#e34c26"],
  css: ["CSS", "#663399"],
  scss: ["SCSS", "#c6538c"],
  c: ["C", "#555555"],
  h: ["C", "#555555"],
  cpp: ["C++", "#f34b7d"],
  cs: ["C#", "#178600"],
  py: ["Python", "#3572A5"],
  kt: ["Kotlin", "#A97BFF"],
  go: ["Go", "#00ADD8"],
  php: ["PHP", "#4F5D95"],
  vue: ["Vue", "#41b883"],
  sh: ["Shell", "#89e051"],
};

async function api(caminho) {
  const resposta = await fetch(`https://api.github.com${caminho}`, {
    headers: {
      Accept: "application/vnd.github+json",
      ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }),
    },
  });
  if (resposta.status === 409) return null; // repositório vazio
  if (!resposta.ok) throw new Error(`GitHub respondeu ${resposta.status} em ${caminho}`);
  return resposta.json();
}

async function somarLinguagens() {
  const repositorios = [];
  for (let pagina = 1; ; pagina++) {
    const lote = await api(`/users/${USUARIO}/repos?type=owner&per_page=100&page=${pagina}`);
    repositorios.push(...lote);
    if (lote.length < 100) break;
  }

  const totais = new Map();
  // O repositório do perfil fica de fora: o código dele é só este gerador.
  const projetos = repositorios.filter((r) => !r.fork && !r.private && r.name !== USUARIO);
  for (const repo of projetos) {
    const branch = encodeURIComponent(repo.default_branch);
    const arvore = await api(`/repos/${repo.full_name}/git/trees/${branch}?recursive=1`);
    for (const arquivo of arvore?.tree ?? []) {
      if (arquivo.type !== "blob") continue;
      const partes = arquivo.path.split("/");
      const nome = partes.pop();
      if (partes.some((pasta) => PASTAS_IGNORADAS.has(pasta))) continue;
      const linguagem = LINGUAGENS[nome.split(".").pop().toLowerCase()];
      if (!linguagem || nome.includes(".min.")) continue;
      const [rotulo, cor] = linguagem;
      const atual = totais.get(rotulo) ?? { rotulo, cor, bytes: 0 };
      atual.bytes += arquivo.size;
      totais.set(rotulo, atual);
    }
  }

  const maiores = [...totais.values()].sort((a, b) => b.bytes - a.bytes).slice(0, QUANTIDADE);
  const soma = maiores.reduce((total, l) => total + l.bytes, 0);
  if (soma === 0) throw new Error("Nenhum arquivo de código encontrado.");
  return maiores.map((l) => ({ ...l, porcento: (l.bytes / soma) * 100 }));
}

function desenharCard(linguagens) {
  const card = { x: 766, y: 42, largura: 382, altura: 216 };
  const esquerda = card.x + 26;
  const larguraBarra = card.largura - 52;

  let x = esquerda;
  const barra = linguagens.map((l) => {
    const largura = (l.porcento / 100) * larguraBarra;
    const trecho = `<rect x="${x.toFixed(2)}" y="104" width="${largura.toFixed(2)}" height="11" fill="${l.cor}"/>`;
    x += largura;
    return trecho;
  });

  const porColuna = Math.ceil(linguagens.length / 2);
  const legenda = linguagens.map((l, i) => {
    const cx = esquerda + 6 + Math.floor(i / porColuna) * 180;
    const y = 151 + (i % porColuna) * 36;
    const atraso = (0.7 + i * 0.2).toFixed(1);
    return (
      `<g class="linguagem" style="animation-delay:${atraso}s"><circle cx="${cx}" cy="${y - 6}" r="6.5" fill="${l.cor}" stroke="#F5F5F4" stroke-opacity=".25"/>` +
      `<text x="${cx + 15}" y="${y}">${l.rotulo} ${l.porcento.toFixed(1).replace(".", ",")}%</text></g>`
    );
  });

  // As animações só definem o estado inicial: sem suporte a elas, o card aparece completo.
  return `
  <style>
    @keyframes encher { from { width: 0 } }
    @keyframes surgir { from { opacity: 0 } }
    #barra rect { animation: encher 1.6s ease-in-out .3s backwards }
    .linguagem { animation: surgir .4s ease-in-out backwards }
    @media (prefers-reduced-motion: reduce) { #barra rect, .linguagem { animation: none } }
  </style>
  <g id="tecnologias" font-family="Inter, Segoe UI, Arial, sans-serif">
    <clipPath id="barra"><rect x="${esquerda}" y="104" width="${larguraBarra}" height="11" rx="5.5"/></clipPath>
    <rect x="${card.x}" y="${card.y}" width="${card.largura}" height="${card.altura}" rx="10" fill="#12151B" stroke="#3A404C" stroke-width="1.5"/>
    <text x="${esquerda}" y="84" fill="#F89820" font-size="24" font-weight="600">Tecnologias</text>
    <rect x="${esquerda}" y="104" width="${larguraBarra}" height="11" rx="5.5" fill="#2A2F38"/>
    <g clip-path="url(#barra)">${barra.join("")}</g>
    <g fill="#E7E5E4" font-size="18" font-weight="500">
      ${legenda.join("\n      ")}
    </g>
  </g>
</svg>
`;
}

const linguagens = await somarLinguagens();
const base = await readFile(new URL("../assets/banner.svg", import.meta.url), "utf8");
const banner = base.replace(/\s*<\/svg>\s*$/, () => "\n" + desenharCard(linguagens));

await mkdir(new URL("../dist/", import.meta.url), { recursive: true });
await writeFile(new URL("../dist/banner.svg", import.meta.url), banner);
console.table(linguagens.map(({ rotulo, bytes, porcento }) => ({ rotulo, bytes, porcento: porcento.toFixed(2) })));
