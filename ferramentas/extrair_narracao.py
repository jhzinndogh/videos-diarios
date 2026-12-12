# Imprime o BLOCO DE NARRAÇÃO LIMPO de um roteiro (.md): tudo depois do título "## 3." até o próximo título.
import sys, re
t = open(sys.argv[1], encoding="utf-8").read()
m = re.search(r"^#+\s*3\.?.*NARRA[ÇC][ÃA]O.*$", t, re.M | re.I)
if not m: sys.exit("seção '## 3. BLOCO DE NARRAÇÃO LIMPO' não encontrada")
body = t[m.end():]
n = re.search(r"^#{1,3}\s", body, re.M)
body = body[: n.start()] if n else body
body = re.sub(r"[*_`>]", "", body).strip()
print(re.sub(r"\s+", " ", body))
