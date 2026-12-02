package service;

import config.TransactionManager;
import dao.UsuarioDAO;
import java.sql.SQLException;
import model.Aluno;
import model.Usuario;

/**
 * Serviço responsável por autenticação (UC1) e cadastro de usuários (UC1e1 /
 * RN01 / RN02).
 */
public class AuthService {

    private final UsuarioDAO usuarioDAO;

    public AuthService() {
        this(new UsuarioDAO());
    }

    public AuthService(UsuarioDAO usuarioDAO) {
        this.usuarioDAO = usuarioDAO;
    }

    /**
     * Autentica um usuário por e-mail e senha (UC1 / RN01).
     */
    public Usuario autenticar(String email, String senha) {
        if (isBlank(email) || isBlank(senha)) {
            throw new IllegalArgumentException("E-mail e senha são obrigatórios.");
        }

        try {
            Usuario usuario = usuarioDAO.buscarPorEmail(email.trim());
            if (usuario == null || !usuario.autenticar(senha)) {
                throw new IllegalArgumentException("E-mail ou senha inválidos.");
            }
            return usuario;
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao consultar usuário para autenticação.", e);
        }
    }

    /**
     * Cadastra um novo usuário validando perfil e campos obrigatórios de Aluno
     * (RN01 / RN02).
     */
    public void cadastrarUsuario(Usuario usuario) {
        if (usuario == null) {
            throw new IllegalArgumentException("Dados do usuário são obrigatórios.");
        }
        if (isBlank(usuario.getNome()) || isBlank(usuario.getEmail())
                || isBlank(usuario.getSenhaHash()) || usuario.getPerfil() == null) {
            throw new IllegalArgumentException("Nome, e-mail, senha e perfil são obrigatórios.");
        }

        if (usuario instanceof Aluno aluno) {
            if (isBlank(aluno.getMatricula())) {
                aluno.setMatricula(gerarProximaMatricula());
            }
            if (isBlank(aluno.getMatricula()) || isBlank(aluno.getCurso()) || isBlank(aluno.getEndereco())) {
                throw new IllegalArgumentException(
                        "Cadastro de aluno exige matrícula, curso e endereço (RN02).");
            }
        }

        String emailNormalizado = usuario.getEmail().trim();
        usuario.setEmail(emailNormalizado);

        try {
            if (usuarioDAO.buscarPorEmail(emailNormalizado) != null) {
                throw new IllegalStateException("Já existe um usuário cadastrado com o e-mail informado.");
            }
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao verificar unicidade de e-mail.", e);
        }

        if (!isSha256Hex(usuario.getSenhaHash())) {
            usuario.setSenhaHash(Usuario.gerarHash(usuario.getSenhaHash()));
        }

        TransactionManager.executarSemRetorno(conn -> usuarioDAO.inserir(conn, usuario));
    }

    /**
     * incrementa o valor da matrícula
     */
    public String gerarProximaMatricula() {
        try {
            int anoAtual = java.time.Year.now().getValue();
            return usuarioDAO.gerarProximaMatricula(anoAtual);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao gerar próxima matrícula.", e);
        }
    }

    /**
     * Lista os alunos cadastrados aplicando filtro opcional por nome, matrícula ou
     * e-mail.
     */
    public java.util.List<Aluno> listarAlunos(String filtro) {
        try {
            return usuarioDAO.listarAlunos(filtro);
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao listar alunos cadastrados.", e);
        }
    }

    /**
     * Busca um aluno pela matrícula exata.
     */
    public Aluno buscarAlunoPorMatricula(String matricula) {
        if (isBlank(matricula)) {
            throw new IllegalArgumentException("Matrícula é obrigatória.");
        }
        try {
            Aluno aluno = usuarioDAO.buscarAlunoPorMatricula(matricula.trim());
            if (aluno == null) {
                throw new IllegalArgumentException("Aluno não encontrado para a matrícula: " + matricula.trim());
            }
            return aluno;
        } catch (SQLException e) {
            throw new RuntimeException("Erro ao buscar aluno por matrícula.", e);
        }
    }

    private boolean isBlank(String valor) {
        return valor == null || valor.isBlank();
    }

    private boolean isSha256Hex(String valor) {
        return valor != null && valor.length() == 64 && valor.matches("^[0-9a-fA-F]{64}$");
    }
}
