-- =============================================================================
-- UniBiblio — Massa de Dados Inicial (Seed)
-- Credenciais de teste (hashes SHA-256 compatíveis com Usuario.gerarHash):
--   admin@unibiblio.edu.br          -> senha: admin123
--   bibliotecario@unibiblio.edu.br  -> senha: bibli123
--   maria.silva@aluno.edu.br        -> senha: aluno123 (regular)
--   joao.santos@aluno.edu.br        -> senha: aluno123 (inadimplente - atraso)
-- =============================================================================

USE unibiblio;

-- Usuários (1 Administrador, 1 Bibliotecário, 2 Alunos)
INSERT INTO usuarios (id, nome, email, senha_hash, perfil, matricula, curso, endereco) VALUES
(1, 'Carlos Administrador', 'admin@unibiblio.edu.br',
 '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
 'ADMINISTRADOR', NULL, NULL, NULL),
(2, 'Ana Bibliotecária', 'bibliotecario@unibiblio.edu.br',
 'cbba1e9abd34c6c0b419589c1a483f38fc6c7913afe0268f143be4b54dfbb460',
 'BIBLIOTECARIO', NULL, NULL, NULL),
(3, 'Maria Silva', 'maria.silva@aluno.edu.br',
 'fd5675ae2e933b4070e682938203dcbb978966909cf03f3d9c4f271ad1b3107b',
 'ALUNO', '20260001', 'Ciência da Computação', 'Rua das Flores, 120 - Centro'),
(4, 'João Santos', 'joao.santos@aluno.edu.br',
 'fd5675ae2e933b4070e682938203dcbb978966909cf03f3d9c4f271ad1b3107b',
 'ALUNO', '20260002', 'Engenharia de Software', 'Av. Universitária, 450 - Campus');

-- Livros (2 títulos)
INSERT INTO livros (id, titulo, isbn, autor_principal, ano_publicacao) VALUES
(1, 'Engenharia de Software Moderna', '978-65-00-00001-1', 'Marco Tulio Valente', 2020),
(2, 'Clean Code: A Handbook of Agile Software Craftsmanship', '978-0-13-235088-4', 'Robert C. Martin', 2008),
(3, 'O Mundo como Vontade e Representação', '978-85-393-0566-7', 'Arthur Schopenhauer', 1818),
(4, 'Algoritmos: Teoria e Prática', '978-85-352-3699-6', 'Thomas H. Cormen', 2012),
(5, 'Padrões de Projetos: Soluções Reutilizáveis de Software Orientados a Objetos', '978-85-730-7610-3', 'Erich Gamma', 2000),
(6, 'Arquitetura Limpa: O Guia do Artesão para Estrutura e Design de Software', '978-85-508-0460-6', 'Robert C. Martin', 2019),
(7, 'Sistemas de Banco de Dados', '978-85-430-2500-1', 'Ramez Elmasri', 2018),
(8, 'Redes de Computadores', '978-85-760-5924-0', 'Andrew S. Tanenbaum', 2011),
(9, 'Sistemas Operacionais Modernos', '978-85-430-0567-6', 'Andrew S. Tanenbaum', 2016),
(10, 'Refatoração: Aperfeiçoando o Design de Códigos Existentes', '978-85-752-2724-4', 'Martin Fowler', 2020),
(11, 'Domain-Driven Design: Atacando as Complexidades no Coração do Software', '978-85-508-0065-3', 'Eric Evans', 2016),
(12, 'Java Efetivo: As Melhores Práticas para a Plataforma Java', '978-85-508-0462-0', 'Joshua Bloch', 2019),
(13, 'Entendendo Algoritmos: Um Guia Ilustrado Para Programadores', '978-85-752-2563-9', 'Aditya Y. Bhargava', 2017),
(14, 'O Programador Pragmático: De Aprendiz a Mestre', '978-85-778-0700-0', 'Andrew Hunt', 2010),
(15, 'Inteligência Artificial: Uma Abordagem Moderna', '978-85-951-5949-5', 'Stuart Russell', 2022),
(16, 'Use a Cabeça! Java', '978-85-760-8173-9', 'Kathy Sierra', 2007),
(17, 'Introdução à Linguagem SQL', '978-85-752-2501-1', 'Thomas Nield', 2016),
(18, 'Designing Data-Intensive Applications', '978-1-449-37332-0', 'Martin Kleppmann', 2017),
(19, 'Estrutura e Interpretação de Programas de Computador', '978-0-262-51087-5', 'Harold Abelson', 1996),
(20, 'Código: A Linguagem Oculta do Hardware e do Software', '978-0-735-61131-3', 'Charles Petzold', 2000),
(21, 'O Mítico Homem-Mês: Ensaios Sobre Engenharia de Software', '978-0-201-83595-3', 'Frederick P. Brooks Jr.', 1995),
(22, 'Test-Driven Development: Teste e Design no Mundo Real', '978-85-662-5004-6', 'Mauricio Aniche', 2012),
(23, 'Introdução à Teoria da Computação', '978-85-221-0499-4', 'Michael Sipser', 2013),
(24, 'Estruturas de Dados e Algoritmos em Java', '978-85-739-3375-8', 'Robert Lafore', 2004);

-- Exemplares físicos
INSERT INTO exemplares (codigo_barras, livro_id, status) VALUES
('EX-0001', 1, 'DISPONIVEL'),
('EX-0002', 1, 'DISPONIVEL'),
('EX-0003', 2, 'EMPRESTADO'),
('EX-0004', 2, 'DISPONIVEL'),
('EX-0005', 3, 'DISPONIVEL'),
('EX-0006', 3, 'DISPONIVEL'),
-- Livro 4 (3 exemplares)
('EX-0007', 4, 'DISPONIVEL'),
('EX-0008', 4, 'DISPONIVEL'),
('EX-0009', 4, 'DISPONIVEL'),
-- Livro 5 (1 exemplar)
('EX-0010', 5, 'DISPONIVEL'),
-- Livro 6 (2 exemplares)
('EX-0011', 6, 'DISPONIVEL'),
('EX-0012', 6, 'DISPONIVEL'),
-- Livro 7 (3 exemplares)
('EX-0013', 7, 'DISPONIVEL'),
('EX-0014', 7, 'DISPONIVEL'),
('EX-0015', 7, 'DISPONIVEL'),
-- Livro 8 (2 exemplares)
('EX-0016', 8, 'DISPONIVEL'),
('EX-0017', 8, 'DISPONIVEL'),
-- Livro 9 (1 exemplar)
('EX-0018', 9, 'DISPONIVEL'),
-- Livro 10 (2 exemplares)
('EX-0019', 10, 'DISPONIVEL'),
('EX-0020', 10, 'DISPONIVEL'),
-- Livro 11 (1 exemplar)
('EX-0021', 11, 'DISPONIVEL'),
-- Livro 12 (3 exemplares)
('EX-0022', 12, 'DISPONIVEL'),
('EX-0023', 12, 'DISPONIVEL'),
('EX-0024', 12, 'DISPONIVEL'),
-- Livro 13 (3 exemplares)
('EX-0025', 13, 'DISPONIVEL'),
('EX-0026', 13, 'DISPONIVEL'),
('EX-0027', 13, 'DISPONIVEL'),
-- Livro 14 (2 exemplares)
('EX-0028', 14, 'DISPONIVEL'),
('EX-0029', 14, 'DISPONIVEL'),
-- Livro 15 (2 exemplares)
('EX-0030', 15, 'DISPONIVEL'),
('EX-0031', 15, 'DISPONIVEL'),
-- Livro 16 (1 exemplar)
('EX-0032', 16, 'DISPONIVEL'),
-- Livro 17 (2 exemplares)
('EX-0033', 17, 'DISPONIVEL'),
('EX-0034', 17, 'DISPONIVEL'),
-- Livro 18 (2 exemplares)
('EX-0035', 18, 'DISPONIVEL'),
('EX-0036', 18, 'DISPONIVEL'),
-- Livro 19 (1 exemplar)
('EX-0037', 19, 'DISPONIVEL'),
-- Livro 20 (2 exemplares)
('EX-0038', 20, 'DISPONIVEL'),
('EX-0039', 20, 'DISPONIVEL'),
-- Livro 21 (1 exemplar)
('EX-0040', 21, 'DISPONIVEL'),
-- Livro 22 (3 exemplares)
('EX-0041', 22, 'DISPONIVEL'),
('EX-0042', 22, 'DISPONIVEL'),
('EX-0043', 22, 'DISPONIVEL'),
-- Livro 23 (2 exemplares)
('EX-0044', 23, 'DISPONIVEL'),
('EX-0045', 23, 'DISPONIVEL'),
-- Livro 24 (1 exemplar)
('EX-0046', 24, 'DISPONIVEL');

-- Empréstimo ativo vencido para o aluno João Santos (id=4) testar bloqueio de inadimplência (RN07 / UC9)
-- e relatório gerencial de atrasos (RN14 / UC14).
INSERT INTO emprestimos (id, data_inicio, data_prevista, data_devolucao, status, aluno_id, codigo_barras) VALUES
(1, DATE_SUB(CURDATE(), INTERVAL 10 DAY), DATE_SUB(CURDATE(), INTERVAL 3 DAY), NULL, 'ATIVO', 4, 'EX-0003');

