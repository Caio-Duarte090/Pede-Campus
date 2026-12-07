
-- =====================================================
-- DADOS DE EXEMPLO - PEDE CAMPUS
-- Executar depois do schema.sql
-- Banco: pede_campus_app
-- =====================================================

BEGIN;

-- =====================================================
-- 1. CAMPUS
-- =====================================================

INSERT INTO CAMPUS
    (id_campus, nome, localizacao)
VALUES
    (1, 'Campus Central', 'Rua das Palmeiras, 100'),
    (2, 'Campus Norte', 'Av. Universitária, 500');


-- =====================================================
-- 2. ESTABELECIMENTO
-- =====================================================

INSERT INTO ESTABELECIMENTO
    (id_empresa, nome, localizacao_campus, cnpj,
     horario_funcionamento, FK_CAMPUS_id_campus)
VALUES
    (1, 'Cantina Central', 'Bloco A, térreo',
     '12.345.678/0001-90', 'Seg-Sex 08:00-20:00', 1),

    (2, 'Café do Pátio', 'Pátio principal',
     '23.456.789/0001-01', 'Seg-Sex 07:30-18:00', 1),

    (3, 'Lanches Norte', 'Biblioteca, entrada',
     '34.567.890/0001-12', 'Seg-Sex 09:00-19:00', 2);


-- =====================================================
-- 3. CLIENTE
-- =====================================================

INSERT INTO CLIENTE
    (id_cliente, nome, senha, email, telefone,
     FK_CAMPUS_id_campus)
VALUES
    (1, 'Ana Souza', 'senha_demo_ana',
     'ana.souza@example.com', '(11) 99911-2233', 1),

    (2, 'Bruno Lima', 'senha_demo_bruno',
     'bruno.lima@example.com', '(11) 99922-3344', 1),

    (3, 'Carla Mendes', 'senha_demo_carla',
     'carla.mendes@example.com', '(11) 99933-4455', 2),

    (4, 'Diego Alves', 'senha_demo_diego',
     'diego.alves@example.com', '(11) 99944-5566', 1);


-- =====================================================
-- 4. PROMOCAO
-- =====================================================

INSERT INTO PROMOCAO
    (id_promocao, nome, percentual_desconto,
     data_inicio, data_fim, ativo,
     FK_ESTABELECIMENTO_id_empresa)
VALUES
    (1, 'Boas-vindas 10%', 10.00,
     DATE '2026-01-01', DATE '2026-12-31', TRUE, 1),

    (2, 'Café da manhã 15%', 15.00,
     DATE '2026-01-01', DATE '2026-06-30', TRUE, 2),

    (3, 'Promoção encerrada', 5.00,
     DATE '2025-01-01', DATE '2025-12-31', FALSE, 3);


-- =====================================================
-- 5. PRODUTO
-- =====================================================

INSERT INTO PRODUTO
    (id_produto, descricao, nome, categoria,
     qtd_estoque, preco_base,
     FK_ESTABELECIMENTO_id_empresa)
VALUES
    (1, 'Sanduíche de queijo e tomate',
     'Sanduíche natural', 'Lanche', 25, 12.50, 1),

    (2, 'Suco de laranja natural, 300 ml',
     'Suco de laranja', 'Bebida', 18, 8.00, 1),

    (3, 'Café coado, 200 ml',
     'Café coado', 'Bebida', 40, 5.00, 2),

    (4, 'Pão de queijo tradicional',
     'Pão de queijo', 'Lanche', 6, 4.50, 2),

    (5, 'Hambúrguer com queijo',
     'Hambúrguer', 'Lanche', 14, 18.00, 3),

    (6, 'Água mineral, 500 ml',
     'Água mineral', 'Bebida', 30, 3.50, 3);


-- =====================================================
-- 6. PEDIDO
-- =====================================================

INSERT INTO PEDIDO
    (id_pedido, valor_total, codigo_retirada,
     data_hora_pedido, status,
     FK_CLIENTE_id_cliente,
     FK_ESTABELECIMENTO_id_empresa,
     FK_PROMOCAO_id_promocao,
     nome_estabelecimento_snapshot,
     local_retirada_snapshot,
     status_preparo)
VALUES
    (1, 18.00, 'RET-1001',
     TIMESTAMP '2026-04-10 09:15:00',
     'concluido', 1, 1, 1,
     'Cantina Central', 'Bloco A, térreo', 'pronto'),

    (2, 14.50, 'RET-1002',
     TIMESTAMP '2026-04-10 10:05:00',
     'em_preparo', 2, 2, 2,
     'Café do Pátio', 'Pátio principal', 'em_preparo'),

    (3, 21.50, 'RET-1003',
     TIMESTAMP '2026-04-11 12:30:00',
     'concluido', 3, 3, NULL,
     'Lanches Norte', 'Biblioteca, entrada', 'pronto'),

    (4, 12.50, 'RET-1004',
     TIMESTAMP '2026-04-12 15:45:00',
     'aguardando_pagamento', 1, 1, NULL,
     'Cantina Central', 'Bloco A, térreo', 'recebido'),

    (5, 10.00, 'RET-1005',
     TIMESTAMP '2026-04-12 08:20:00',
     'cancelado', 4, 2, NULL,
     'Café do Pátio', 'Pátio principal', 'cancelado');


-- =====================================================
-- 7. ITEM_PEDIDO
-- =====================================================

INSERT INTO ITEM_PEDIDO
    (id_item_pedido, quantidade, preco_unitario,
     FK_PRODUTO_id_produto, FK_PEDIDO_id_pedido,
     nome_produto_snapshot)
VALUES
    (1, 1, 12.50, 1, 1, 'Sanduíche natural'),
    (2, 1, 5.50, 2, 1, 'Suco de laranja'),
    (3, 2, 5.00, 3, 2, 'Café coado'),
    (4, 1, 4.50, 4, 2, 'Pão de queijo'),
    (5, 1, 18.00, 5, 3, 'Hambúrguer'),
    (6, 1, 3.50, 6, 3, 'Água mineral'),
    (7, 1, 12.50, 1, 4, 'Sanduíche natural'),
    (8, 2, 5.00, 3, 5, 'Café coado');


-- =====================================================
-- 8. PAGAMENTO
-- =====================================================

INSERT INTO PAGAMENTO
    (id_pagamento, forma_pagamento, valor,
     status_pagamento, data_hora_pagamento,
     FK_PEDIDO_id_pedido)
VALUES
    (1, 'PIX', 18.00, 'aprovado',
     TIMESTAMP '2026-04-10 09:16:00', 1),

    (2, 'cartao_credito', 14.50, 'aprovado',
     TIMESTAMP '2026-04-10 10:06:00', 2),

    (3, 'dinheiro', 21.50, 'aprovado',
     TIMESTAMP '2026-04-11 12:31:00', 3),

    (4, 'PIX', 10.00, 'estornado',
     TIMESTAMP '2026-04-12 08:21:00', 5),

    (5, 'PIX', 12.50, 'pendente', NULL, 4);


-- =====================================================
-- 9. ESTOQUE
-- =====================================================

INSERT INTO ESTOQUE
    (id_movimento, quantidade_atual, data_atualizacao,
     tipo_entrada_saida, FK_PRODUTO_id_produto)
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


-- =====================================================
-- 10. HISTORICO DE STATUS DOS PEDIDOS
-- =====================================================

INSERT INTO PEDIDO_STATUS_HISTORICO
    (FK_PEDIDO_id_pedido, status_preparo,
     ator_tipo, ator_id, data_hora_status)
VALUES
    (1, 'recebido', 'sistema', NULL,
     TIMESTAMP '2026-04-10 09:15:00'),

    (1, 'em_preparo', 'empresa', 1,
     TIMESTAMP '2026-04-10 09:20:00'),

    (1, 'pronto', 'empresa', 1,
     TIMESTAMP '2026-04-10 09:35:00'),

    (2, 'recebido', 'sistema', NULL,
     TIMESTAMP '2026-04-10 10:05:00'),

    (2, 'em_preparo', 'empresa', 2,
     TIMESTAMP '2026-04-10 10:15:00'),

    (3, 'recebido', 'sistema', NULL,
     TIMESTAMP '2026-04-11 12:30:00'),

    (3, 'em_preparo', 'empresa', 3,
     TIMESTAMP '2026-04-11 12:40:00'),

    (3, 'pronto', 'empresa', 3,
     TIMESTAMP '2026-04-11 13:00:00'),

    (4, 'recebido', 'sistema', NULL,
     TIMESTAMP '2026-04-12 15:45:00'),

    (5, 'recebido', 'sistema', NULL,
     TIMESTAMP '2026-04-12 08:20:00'),

    (5, 'cancelado', 'sistema', NULL,
     TIMESTAMP '2026-04-12 08:21:00');


-- =====================================================
-- 11. NOTIFICACOES PARA EMPRESAS
-- =====================================================

INSERT INTO NOTIFICACAO_EMPRESA
    (FK_ESTABELECIMENTO_id_empresa,
     FK_PEDIDO_id_pedido,
     tipo, mensagem,
     data_hora_criacao, data_hora_lida)
VALUES
    (2, 2, 'pedido_em_preparo',
     'O pedido RET-1002 está em preparação.',
     TIMESTAMP '2026-04-10 10:15:00', NULL),

    (1, 4, 'pagamento_pendente',
     'O pedido RET-1004 está aguardando pagamento.',
     TIMESTAMP '2026-04-12 15:45:00', NULL);


-- =====================================================
-- 12. ATUALIZACAO DAS SEQUENCIAS
-- =====================================================

SELECT setval(pg_get_serial_sequence('cliente', 'id_cliente'), MAX(id_cliente)) FROM CLIENTE;
SELECT setval(pg_get_serial_sequence('estabelecimento', 'id_empresa'), MAX(id_empresa)) FROM ESTABELECIMENTO;
SELECT setval(pg_get_serial_sequence('promocao', 'id_promocao'), MAX(id_promocao)) FROM PROMOCAO;
SELECT setval(pg_get_serial_sequence('produto', 'id_produto'), MAX(id_produto)) FROM PRODUTO;
SELECT setval(pg_get_serial_sequence('estoque', 'id_movimento'), MAX(id_movimento)) FROM ESTOQUE;

SELECT setval(
    pg_get_serial_sequence('pedido', 'id_pedido'),
    (SELECT MAX(id_pedido) FROM PEDIDO),
    TRUE
);

SELECT setval(
    pg_get_serial_sequence('item_pedido', 'id_item_pedido'),
    (SELECT MAX(id_item_pedido) FROM ITEM_PEDIDO),
    TRUE
);

SELECT setval(
    pg_get_serial_sequence('pagamento', 'id_pagamento'),
    (SELECT MAX(id_pagamento) FROM PAGAMENTO),
    TRUE
);

SELECT setval(
    pg_get_serial_sequence(
        'pedido_status_historico', 'id_status_historico'
    ),
    (SELECT MAX(id_status_historico)
     FROM PEDIDO_STATUS_HISTORICO),
    TRUE
);

SELECT setval(
    pg_get_serial_sequence('notificacao_empresa', 'id_notificacao'),
    (SELECT MAX(id_notificacao) FROM NOTIFICACAO_EMPRESA),
    TRUE
);


COMMIT;

-- FIM DO SEED
