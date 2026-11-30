"""Gera os dados sinteticos, roda o motor e exporta o JSON que o front estatico le em docs/dados/."""
import json
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from rastro.gerador import gerar  # noqa: E402
from rastro.motor import montar_caso  # noqa: E402

RAIZ = os.path.join(os.path.dirname(__file__), "..")


def brl(v):
    return "R$ " + f"{v:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def preencher(modelo, conta, caso):
    campos = {
        "recebido": brl(conta["recebido_rastreado"]),
        "bloqueavel": brl(conta["bloqueavel_agora"]),
        "score": str(conta["score"]),
        "classificacao": conta["classificacao"],
        "nivel": str(conta["nivel"]),
        "banco": conta["banco"],
        "chave": conta["chave_pix"],
        "hora": datetime.fromisoformat(conta["primeira_entrada"]).strftime("%Hh%M"),
        "sinais": "; ".join(s["evidencia"] for s in conta["sinais"]) or "nenhum sinal",
        "recomendacao": conta["recomendacao"],
        "valor_golpe": brl(caso["cenario"]["valor"]),
    }
    return {"titulo": modelo["titulo"], "texto": [p.format(**campos) for p in modelo["texto"]]}


def main():
    mundo = gerar()
    with open(os.path.join(RAIZ, "rastro", "analises.json"), encoding="utf-8") as f:
        analises = json.load(f)
    destino = os.path.join(RAIZ, "docs", "dados")
    os.makedirs(destino, exist_ok=True)
    indice = []
    for cen in mundo["cenarios"]:
        caso = montar_caso(mundo, cen)
        tx = next(t for t in mundo["transacoes"] if t["id"] == cen["transacao_contestada"])
        v = mundo["contas"][tx["origem"]]
        caso["vitima"] = {"id": v["id"], "titular": v["titular"], "banco": v["banco"], "quando": tx["quando"]}
        caso["contas_fora_do_alcance"] = sorted({a["para"] for a in caso["arestas_futuras"] if a.get("destino_final", "").startswith("fora")})
        caso["analises_ia"] = {cid: preencher(m, next(c for c in caso["contas"] if c["id"] == cid), caso)
                               for cid, m in analises.get(cen["id"], {}).items()}
        caso["universo"] = {"contas": len(mundo["contas"]), "transacoes": len(mundo["transacoes"])}
        caso["aviso"] = mundo["aviso"]
        with open(os.path.join(destino, f"{cen['id']}.json"), "w", encoding="utf-8") as f:
            json.dump(caso, f, ensure_ascii=False, indent=1)
        indice.append({"id": cen["id"], "nome": cen["nome"], "valor": cen["valor"]})
    with open(os.path.join(destino, "cenarios.json"), "w", encoding="utf-8") as f:
        json.dump(indice, f, ensure_ascii=False, indent=1)
    print("exportado:", [i["id"] for i in indice])


if __name__ == "__main__":
    main()
