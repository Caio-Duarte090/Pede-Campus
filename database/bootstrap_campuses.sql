-- Dados públicos mínimos usados no cadastro. Nenhuma conta é criada.
INSERT INTO CAMPUS (id_campus, nome, localizacao)
VALUES
  (1, 'Campus Central', 'Bloco A'),
  (2, 'Campus Norte', 'Bloco C')
ON CONFLICT (id_campus) DO NOTHING;
