"""Alimentos de referência por 100 g (valores médios aproximados, baseados em tabelas
de composição como TACO/USDA). Servem para estimativa; rótulos e o plano da
nutricionista prevalecem. (nome, grupo, kcal, proteína, carboidrato, gordura, fibra, porção, g)"""
from __future__ import annotations

FOODS: list[tuple] = [
    # cereais, pães e tubérculos
    ("Arroz branco cozido", "Cereais", 128, 2.5, 28.1, 0.2, 1.6, "1 escumadeira", 90),
    ("Arroz integral cozido", "Cereais", 124, 2.6, 25.8, 1.0, 2.7, "1 escumadeira", 90),
    ("Macarrão cozido", "Cereais", 157, 5.8, 30.9, 0.9, 1.8, "1 pegador", 110),
    ("Pão francês", "Pães", 300, 8.0, 58.6, 3.1, 2.3, "1 unidade", 50),
    ("Pão de forma integral", "Pães", 253, 9.4, 49.9, 3.7, 6.9, "1 fatia", 25),
    ("Pão de queijo", "Pães", 363, 5.1, 34.2, 24.6, 0.6, "1 unidade média", 40),
    ("Tapioca (goma hidratada)", "Cereais", 240, 0.3, 59.6, 0.1, 0.6, "1 tapioca média", 60),
    ("Cuscuz de milho cozido", "Cereais", 113, 2.2, 25.3, 0.7, 2.1, "1 fatia", 100),
    ("Aveia em flocos", "Cereais", 394, 13.9, 66.6, 8.5, 9.1, "2 colheres de sopa", 30),
    ("Batata inglesa cozida", "Tubérculos", 52, 1.2, 11.9, 0.0, 1.3, "1 unidade média", 140),
    ("Batata-doce cozida", "Tubérculos", 77, 0.6, 18.4, 0.1, 2.2, "1 pedaço médio", 120),
    ("Mandioca cozida", "Tubérculos", 125, 0.6, 30.1, 0.3, 1.6, "1 pedaço médio", 100),
    # leguminosas
    ("Feijão carioca cozido", "Leguminosas", 76, 4.8, 13.6, 0.5, 8.5, "1 concha média", 100),
    ("Feijão preto cozido", "Leguminosas", 77, 4.5, 14.0, 0.5, 8.4, "1 concha média", 100),
    ("Lentilha cozida", "Leguminosas", 93, 6.3, 16.3, 0.5, 7.9, "1 concha média", 100),
    ("Grão-de-bico cozido", "Leguminosas", 164, 8.9, 27.4, 2.6, 7.6, "4 colheres de sopa", 80),
    # proteínas
    ("Peito de frango grelhado", "Carnes", 159, 32.0, 0.0, 2.5, 0.0, "1 filé médio", 120),
    ("Patinho bovino grelhado", "Carnes", 219, 35.9, 0.0, 7.3, 0.0, "1 bife médio", 100),
    ("Carne moída refogada", "Carnes", 212, 26.7, 0.0, 10.9, 0.0, "3 colheres de sopa", 75),
    ("Lombo suíno assado", "Carnes", 210, 35.7, 0.0, 6.4, 0.0, "1 fatia média", 80),
    ("Tilápia grelhada", "Peixes", 128, 26.2, 0.0, 2.7, 0.0, "1 filé", 120),
    ("Salmão grelhado", "Peixes", 206, 22.1, 0.0, 12.4, 0.0, "1 posta", 120),
    ("Atum em conserva em água", "Peixes", 116, 25.5, 0.0, 0.8, 0.0, "1 lata drenada", 120),
    ("Ovo cozido", "Ovos", 146, 13.3, 0.6, 9.5, 0.0, "1 unidade", 50),
    ("Ovo frito", "Ovos", 240, 15.6, 1.2, 18.6, 0.0, "1 unidade", 50),
    ("Clara de ovo", "Ovos", 52, 10.9, 0.7, 0.2, 0.0, "1 clara", 33),
    ("Whey protein (média de rótulos)", "Suplementos", 400, 78.0, 8.0, 6.0, 0.0, "1 dose", 30),
    # laticínios
    ("Leite integral", "Laticínios", 61, 3.2, 4.8, 3.3, 0.0, "1 copo (200 ml)", 200),
    ("Leite desnatado", "Laticínios", 35, 3.4, 5.0, 0.2, 0.0, "1 copo (200 ml)", 200),
    ("Iogurte natural integral", "Laticínios", 51, 4.1, 1.9, 3.0, 0.0, "1 pote", 170),
    ("Queijo minas frescal", "Laticínios", 264, 17.4, 3.2, 20.2, 0.0, "1 fatia", 30),
    ("Queijo muçarela", "Laticínios", 330, 22.6, 3.0, 25.2, 0.0, "1 fatia", 20),
    ("Requeijão cremoso", "Laticínios", 257, 9.6, 2.4, 23.4, 0.0, "1 colher de sopa", 30),
    # frutas
    ("Banana prata", "Frutas", 98, 1.3, 26.0, 0.1, 2.0, "1 unidade", 70),
    ("Banana nanica", "Frutas", 92, 1.4, 23.8, 0.1, 1.9, "1 unidade", 100),
    ("Maçã", "Frutas", 56, 0.3, 15.2, 0.0, 1.3, "1 unidade", 150),
    ("Mamão papaia", "Frutas", 40, 0.5, 10.4, 0.1, 1.0, "1/2 unidade", 150),
    ("Laranja pera", "Frutas", 37, 1.0, 8.9, 0.1, 0.8, "1 unidade", 130),
    ("Morango", "Frutas", 30, 0.9, 6.8, 0.3, 1.7, "10 unidades", 120),
    ("Abacate", "Frutas", 96, 1.2, 6.0, 8.4, 6.3, "2 colheres de sopa", 60),
    ("Manga", "Frutas", 72, 0.4, 19.4, 0.2, 1.6, "1 fatia grande", 120),
    ("Uva", "Frutas", 53, 0.7, 13.6, 0.2, 0.9, "1 cacho pequeno", 100),
    ("Melancia", "Frutas", 33, 0.9, 8.1, 0.0, 0.1, "1 fatia", 200),
    ("Açaí (polpa sem açúcar)", "Frutas", 58, 0.8, 6.2, 3.9, 2.6, "1 pacote", 100),
    # vegetais
    ("Alface", "Vegetais", 11, 1.3, 1.7, 0.2, 1.8, "1 prato raso", 50),
    ("Tomate", "Vegetais", 15, 1.1, 3.1, 0.2, 1.2, "1 unidade", 100),
    ("Brócolis cozido", "Vegetais", 25, 2.1, 4.4, 0.5, 3.4, "3 ramos", 60),
    ("Cenoura crua", "Vegetais", 34, 1.3, 7.7, 0.2, 3.2, "1 unidade média", 70),
    ("Abobrinha cozida", "Vegetais", 15, 1.1, 3.0, 0.2, 1.6, "1 pires", 80),
    ("Pepino", "Vegetais", 10, 0.9, 2.0, 0.0, 1.1, "1/2 unidade", 80),
    # gorduras, oleaginosas e outros
    ("Azeite de oliva", "Gorduras", 884, 0.0, 0.0, 100.0, 0.0, "1 colher de sopa", 12),
    ("Manteiga", "Gorduras", 726, 0.4, 0.0, 82.4, 0.0, "1 ponta de faca", 5),
    ("Pasta de amendoim integral", "Oleaginosas", 588, 25.0, 20.0, 50.0, 6.0, "1 colher de sopa", 15),
    ("Castanha-do-pará", "Oleaginosas", 643, 14.5, 15.1, 63.5, 7.9, "2 unidades", 8),
    ("Açúcar", "Açúcares", 387, 0.0, 99.5, 0.0, 0.0, "1 colher de chá", 5),
    ("Mel", "Açúcares", 309, 0.0, 84.0, 0.0, 0.0, "1 colher de sopa", 20),
    ("Chocolate ao leite", "Doces", 540, 7.2, 59.6, 30.3, 2.2, "1 quadradinho", 10),
    ("Café coado sem açúcar", "Bebidas", 9, 0.7, 1.5, 0.1, 0.0, "1 xícara (100 ml)", 100),
    ("Suco de laranja natural", "Bebidas", 33, 0.7, 7.6, 0.1, 0.2, "1 copo (200 ml)", 200),
    ("Refrigerante tipo cola", "Bebidas", 42, 0.0, 10.6, 0.0, 0.0, "1 lata (350 ml)", 350),
]

MEALS = [
    ("cafe", "Café da manhã"),
    ("lanche_manha", "Lanche da manhã"),
    ("almoco", "Almoço"),
    ("lanche_tarde", "Lanche da tarde"),
    ("pre_treino", "Pré-treino"),
    ("pos_treino", "Pós-treino"),
    ("jantar", "Jantar"),
    ("ceia", "Ceia"),
]
MEAL_KEYS = {k for k, _ in MEALS}
