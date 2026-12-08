-- Dados fictícios para o ambiente local. Execute após o seed base e as migrações.
BEGIN;

INSERT INTO ESTABELECIMENTO (
    nome, localizacao_campus, cnpj, horario_funcionamento,
    FK_CAMPUS_id_campus, email_comercial, telefone, nome_responsavel, cpf_responsavel, senha
)
VALUES (
    'Cantina Ipê', 'Bloco Demo', '00.000.000/0000-00', '08:00 - 18:00',
    1, 'empresa.demo@example.com', '(00) 00000-0000', 'Responsavel Demo', '000.000.000-00',
    '$2b$12$Rz1YJT0mwe/sbLC4v/0Dn.fgB2.YKmoTd.5.5LOlCH8dPo14/xT32'
)
ON CONFLICT (LOWER(email_comercial)) WHERE email_comercial IS NOT NULL DO NOTHING;

-- Serialize execuções simultâneas do seed para esta cantina.
SELECT id_empresa FROM ESTABELECIMENTO
WHERE email_comercial = 'empresa.demo@example.com' AND cnpj = '00.000.000/0000-00'
FOR UPDATE;

WITH cardapio (nome, descricao, categoria, preco, quantidade) AS (
    VALUES
        ('coxinha', '12', 'Lanches', 5.00, 8),
        ('Sanduiche', '', 'Lanches', 12.00, 10),
        ('Pão de queijo', 'Porção com duas unidades.', 'Lanches', 6.50, 30),
        ('Sanduíche natural de frango', 'Pão integral com frango desfiado, alface e cenoura.', 'Lanches', 12.50, 15),
        ('Bolo de cenoura', 'Fatia com cobertura de chocolate.', 'Doces', 8.00, 12),
        ('Suco de laranja', 'Suco natural, 300 ml.', 'Bebidas', 9.00, 20),
        ('Café coado', 'Café preparado na hora, 150 ml.', 'Bebidas', 4.50, 30),
        ('limonada', '', 'Bebidas', 5.00, 1)
), novos_produtos AS (
    INSERT INTO PRODUTO (nome, descricao, categoria, preco_base, qtd_estoque, FK_ESTABELECIMENTO_id_empresa)
    SELECT cardapio.nome, cardapio.descricao, cardapio.categoria, cardapio.preco, cardapio.quantidade, empresa.id_empresa
    FROM cardapio
    CROSS JOIN ESTABELECIMENTO AS empresa
    WHERE empresa.email_comercial = 'empresa.demo@example.com'
      AND empresa.cnpj = '00.000.000/0000-00'
      AND NOT EXISTS (
          SELECT 1 FROM PRODUTO AS produto
          WHERE produto.FK_ESTABELECIMENTO_id_empresa = empresa.id_empresa
            AND LOWER(produto.nome) = LOWER(cardapio.nome)
      )
    RETURNING id_produto, qtd_estoque
)
INSERT INTO ESTOQUE (quantidade_atual, data_atualizacao, tipo_entrada_saida, FK_PRODUTO_id_produto)
SELECT qtd_estoque, CURRENT_DATE, 'entrada', id_produto FROM novos_produtos;

COMMIT;
