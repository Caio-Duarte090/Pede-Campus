-- Dados de exemplo para o banco de pedidos de estabelecimentos em campus.
-- Execute depois do script CREATE TABLE. Os IDs são informados explicitamente,
-- portanto este arquivo também funciona com PKs INTEGER sem IDENTITY.

BEGIN;

INSERT INTO CAMPUS (id_campus, nome, localizacao) VALUES
    (1, 'Campus Central', 'Rua das Palmeiras, 100'),
    (2, 'Campus Norte', 'Av. Universitária, 500');

INSERT INTO ESTABELECIMENTO
    (id_empresa, nome, localizacao_campus, cnpj, horario_funcionamento, FK_CAMPUS_id_campus)
VALUES
    (1, 'Cantina Central', 'Bloco A, térreo', '12.345.678/0001-90', 'Seg-Sex 08:00-20:00', 1),
    (2, 'Café do Pátio', 'Pátio principal', '23.456.789/0001-01', 'Seg-Sex 07:30-18:00', 1),
    (3, 'Lanches Norte', 'Biblioteca, entrada', '34.567.890/0001-12', 'Seg-Sex 09:00-19:00', 2);

INSERT INTO CLIENTE (id_cliente, nome, senha, email, telefone, FK_CAMPUS_id_campus) VALUES
    (1, 'Ana Souza', 'senha_demo_ana', 'ana.souza@example.com', '(11) 99911-2233', 1),
    (2, 'Bruno Lima', 'senha_demo_bruno', 'bruno.lima@example.com', '(11) 99922-3344', 1),
    (3, 'Carla Mendes', 'senha_demo_carla', 'carla.mendes@example.com', '(11) 99933-4455', 2),
    (4, 'Diego Alves', 'senha_demo_diego', 'diego.alves@example.com', '(11) 99944-5566', 1);

INSERT INTO PROMOCAO
    (id_promocao, nome, percentual_desconto, data_inicio, data_fim, ativo, FK_ESTABELECIMENTO_id_empresa)
VALUES
    (1, 'Boas-vindas 10%', 10.00, DATE '2026-01-01', DATE '2026-12-31', TRUE, 1),
    (2, 'Café da manhã 15%', 15.00, DATE '2026-01-01', DATE '2026-06-30', TRUE, 2),
    (3, 'Promoção encerrada', 5.00, DATE '2025-01-01', DATE '2025-12-31', FALSE, 3);

INSERT INTO PRODUTO
    (id_produto, descricao, nome, categoria, qtd_estoque, preco_base, FK_ESTABELECIMENTO_id_empresa)
VALUES
    (1, 'Sanduíche de queijo e tomate', 'Sanduíche natural', 'Lanche', 25, 12.50, 1),
    (2, 'Suco de laranja natural, 300 ml', 'Suco de laranja', 'Bebida', 18, 8.00, 1),
    (3, 'Café coado, 200 ml', 'Café coado', 'Bebida', 40, 5.00, 2),
    (4, 'Pão de queijo tradicional', 'Pão de queijo', 'Lanche', 6, 4.50, 2),
    (5, 'Hambúrguer com queijo', 'Hambúrguer', 'Lanche', 14, 18.00, 3),
    (6, 'Água mineral, 500 ml', 'Água mineral', 'Bebida', 30, 3.50, 3);

INSERT INTO PEDIDO
    (id_pedido, valor_total, codigo_retirada, data_hora_pedido, status, FK_CLIENTE_id_cliente, FK_ESTABELECIMENTO_id_empresa, FK_PROMOCAO_id_promocao, status_preparo)
VALUES
    (1, 18.00, 'RET-1001', TIMESTAMP '2026-04-10 09:15:00', 'concluido', 1, 1, 1, 'pronto'),
    (2, 14.50, 'RET-1002', TIMESTAMP '2026-04-10 10:05:00', 'em_preparo', 2, 2, 2, 'em_preparo'),
    (3, 21.50, 'RET-1003', TIMESTAMP '2026-04-11 12:30:00', 'concluido', 3, 3, NULL, 'pronto'),
    (4, 12.50, 'RET-1004', TIMESTAMP '2026-04-12 15:45:00', 'aguardando_pagamento', 1, 1, NULL, 'recebido'),
    (5, 10.00, 'RET-1005', TIMESTAMP '2026-04-12 08:20:00', 'cancelado', 4, 2, NULL, 'cancelado');

INSERT INTO PEDIDO_STATUS_HISTORICO (FK_PEDIDO_id_pedido, status_preparo, ator_tipo, data_hora_status)
SELECT id_pedido, status_preparo, 'sistema', data_hora_pedido FROM PEDIDO;

INSERT INTO ITEM_PEDIDO
    (id_item_pedido, quantidade, preco_unitario, FK_PRODUTO_id_produto, FK_PEDIDO_id_pedido)
VALUES
    (1, 1, 12.50, 1, 1),
    (2, 1, 5.50, 2, 1),
    (3, 2, 5.00, 3, 2),
    (4, 1, 4.50, 4, 2),
    (5, 1, 18.00, 5, 3),
    (6, 1, 3.50, 6, 3),
    (7, 1, 12.50, 1, 4),
    (8, 2, 5.00, 3, 5);

INSERT INTO PAGAMENTO
    (id_pagamento, forma_pagamento, valor, status_pagamento, data_hora_pagamento, FK_PEDIDO_id_pedido)
VALUES
    (1, 'PIX', 18.00, 'aprovado', TIMESTAMP '2026-04-10 09:16:00', 1),
    (2, 'cartao_credito', 14.50, 'aprovado', TIMESTAMP '2026-04-10 10:06:00', 2),
    (3, 'dinheiro', 21.50, 'aprovado', TIMESTAMP '2026-04-11 12:31:00', 3),
    (4, 'PIX', 10.00, 'estornado', TIMESTAMP '2026-04-12 08:21:00', 5);

INSERT INTO ESTOQUE
    ("id_movimento", quantidade_atual, data_atualizacao, tipo_entrada_saida, FK_PRODUTO_id_produto)
VALUES
    (1, 30, DATE '2026-04-01', 'entrada', 1),
    (2, 25, DATE '2026-04-10', 'saida', 1),
    (3, 20, DATE '2026-04-01', 'entrada', 2),
    (4, 18, DATE '2026-04-10', 'saida', 2),
    (5, 50, DATE '2026-04-01', 'entrada', 3),
    (6, 40, DATE '2026-04-12', 'saida', 3),
    (7, 12, DATE '2026-04-01', 'entrada', 4),
    (8, 6, DATE '2026-04-12', 'saida', 4),
    (9, 20, DATE '2026-04-01', 'entrada', 5),
    (10, 14, DATE '2026-04-11', 'saida', 5),
    (11, 40, DATE '2026-04-01', 'entrada', 6),
    (12, 30, DATE '2026-04-11', 'saida', 6);

-- Avança as sequências caso as PKs tenham sido definidas como SERIAL ou IDENTITY.
-- Com PKs INTEGER simples, essas linhas não alteram os dados e são inofensivas.
SELECT setval(pg_get_serial_sequence('campus', 'id_campus'), (SELECT MAX(id_campus) FROM CAMPUS), TRUE)
WHERE pg_get_serial_sequence('campus', 'id_campus') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('estabelecimento', 'id_empresa'), (SELECT MAX(id_empresa) FROM ESTABELECIMENTO), TRUE)
WHERE pg_get_serial_sequence('estabelecimento', 'id_empresa') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('cliente', 'id_cliente'), (SELECT MAX(id_cliente) FROM CLIENTE), TRUE)
WHERE pg_get_serial_sequence('cliente', 'id_cliente') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('promocao', 'id_promocao'), (SELECT MAX(id_promocao) FROM PROMOCAO), TRUE)
WHERE pg_get_serial_sequence('promocao', 'id_promocao') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('pedido', 'id_pedido'), (SELECT MAX(id_pedido) FROM PEDIDO), TRUE)
WHERE pg_get_serial_sequence('pedido', 'id_pedido') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('pagamento', 'id_pagamento'), (SELECT MAX(id_pagamento) FROM PAGAMENTO), TRUE)
WHERE pg_get_serial_sequence('pagamento', 'id_pagamento') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('produto', 'id_produto'), (SELECT MAX(id_produto) FROM PRODUTO), TRUE)
WHERE pg_get_serial_sequence('produto', 'id_produto') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('item_pedido', 'id_item_pedido'), (SELECT MAX(id_item_pedido) FROM ITEM_PEDIDO), TRUE)
WHERE pg_get_serial_sequence('item_pedido', 'id_item_pedido') IS NOT NULL;
SELECT setval(pg_get_serial_sequence('estoque', 'id_movimento'), (SELECT MAX("id_movimento") FROM ESTOQUE), TRUE)
WHERE pg_get_serial_sequence('estoque', 'id_movimento') IS NOT NULL;

COMMIT;
