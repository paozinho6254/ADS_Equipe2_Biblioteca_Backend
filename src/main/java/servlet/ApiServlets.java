package servlet;

import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.databind.DeserializationContext;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.deser.std.StdDeserializer;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.std.StdSerializer;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;
import model.Aluno;
import model.Usuario;
import model.enums.Perfil;

/**
 * Classe base para os servlets da API REST do UniBiblio.
 * Responsável exclusivamente por extração HTTP, validação de sessão/perfil e serialização JSON.
 */
public abstract class ApiServlets extends HttpServlet {

    protected static final String SESSION_USER_KEY = "usuarioLogado";
    private static final ObjectMapper OBJECT_MAPPER = criarObjectMapper();

    @FunctionalInterface
    protected interface AcaoHttp {
        void executar() throws Exception;
    }

    private static ObjectMapper criarObjectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        SimpleModule localDateModule = new SimpleModule();
        localDateModule.addSerializer(LocalDate.class, new StdSerializer<>(LocalDate.class) {
            @Override
            public void serialize(LocalDate value, JsonGenerator gen, SerializerProvider provider)
                    throws IOException {
                gen.writeString(value.format(DateTimeFormatter.ISO_LOCAL_DATE));
            }
        });
        localDateModule.addDeserializer(LocalDate.class, new StdDeserializer<>(LocalDate.class) {
            @Override
            public LocalDate deserialize(JsonParser p, DeserializationContext ctxt) throws IOException {
                String text = p.getValueAsString();
                return (text == null || text.isBlank()) ? null : LocalDate.parse(text.trim());
            }
        });
        mapper.registerModule(localDateModule);
        return mapper;
    }

    protected JsonNode lerJson(HttpServletRequest req) throws IOException {
        req.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String corpo = req.getReader().lines().collect(java.util.stream.Collectors.joining("\n"));
        if (corpo.isBlank()) {
            return OBJECT_MAPPER.createObjectNode();
        }
        return OBJECT_MAPPER.readTree(corpo);
    }

    protected String textoObrigatorio(JsonNode json, String campo) {
        String valor = textoOpcional(json, campo);
        if (valor == null || valor.isBlank()) {
            throw new IllegalArgumentException("Campo obrigatório ausente: " + campo);
        }
        return valor;
    }

    protected String textoOpcional(JsonNode json, String campo) {
        if (json == null || !json.has(campo) || json.get(campo).isNull()) {
            return null;
        }
        return json.get(campo).asText().trim();
    }

    protected int inteiroObrigatorio(JsonNode json, String campo) {
        if (json == null || !json.has(campo) || json.get(campo).isNull()) {
            throw new IllegalArgumentException("Campo numérico obrigatório ausente: " + campo);
        }
        if (!json.get(campo).canConvertToInt()) {
            throw new IllegalArgumentException("Campo inválido (esperado inteiro): " + campo);
        }
        return json.get(campo).asInt();
    }

    protected BigDecimal decimalObrigatorio(JsonNode json, String campo) {
        if (json == null || !json.has(campo) || json.get(campo).isNull()) {
            throw new IllegalArgumentException("Campo monetário obrigatório ausente: " + campo);
        }
        try {
            return new BigDecimal(json.get(campo).asText().trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Valor monetário inválido para o campo: " + campo);
        }
    }

    protected int inteiroParamObrigatorio(HttpServletRequest req, String param) {
        String valor = req.getParameter(param);
        if (valor == null || valor.isBlank()) {
            throw new IllegalArgumentException("Parâmetro obrigatório ausente: " + param);
        }
        try {
            return Integer.parseInt(valor.trim());
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Parâmetro numérico inválido: " + param);
        }
    }

    protected Usuario exigirAutenticado(HttpServletRequest req, HttpServletResponse resp, Perfil... perfisPermitidos)
            throws IOException {
        HttpSession session = req.getSession(false);
        if (session == null || !(session.getAttribute(SESSION_USER_KEY) instanceof Usuario usuario)) {
            enviarErro(resp, HttpServletResponse.SC_UNAUTHORIZED, "Usuário não autenticado.");
            return null;
        }

        if (perfisPermitidos != null && perfisPermitidos.length > 0) {
            boolean autorizado = Arrays.asList(perfisPermitidos).contains(usuario.getPerfil());
            if (!autorizado) {
                enviarErro(resp, HttpServletResponse.SC_FORBIDDEN,
                        "Perfil " + usuario.getPerfil() + " não possui permissão para esta operação.");
                return null;
            }
        }
        return usuario;
    }

    protected Map<String, Object> sanitizarUsuario(Usuario usuario) {
        Map<String, Object> dados = new LinkedHashMap<>();
        dados.put("id", usuario.getId());
        dados.put("nome", usuario.getNome());
        dados.put("email", usuario.getEmail());
        dados.put("perfil", usuario.getPerfil());
        if (usuario instanceof Aluno aluno) {
            dados.put("matricula", aluno.getMatricula());
            dados.put("curso", aluno.getCurso());
            dados.put("endereco", aluno.getEndereco());
        }
        return dados;
    }

    protected void executar(HttpServletResponse resp, AcaoHttp acao) throws IOException {
        try {
            acao.executar();
        } catch (IllegalArgumentException e) {
            enviarErro(resp, HttpServletResponse.SC_BAD_REQUEST, e.getMessage());
        } catch (IllegalStateException e) {
            enviarErro(resp, HttpServletResponse.SC_CONFLICT, e.getMessage());
        } catch (SecurityException e) {
            enviarErro(resp, HttpServletResponse.SC_FORBIDDEN, e.getMessage());
        } catch (Throwable t) {
            registrarErroInterno(t);
            Throwable causa = obterCausaRaiz(t);
            String detalhe = t.getMessage();
            if (causa != null && causa != t && causa.getMessage() != null) {
                detalhe = detalhe + " | Causa raiz (" + causa.getClass().getSimpleName() + "): " + causa.getMessage();
            }
            enviarErro(resp, HttpServletResponse.SC_INTERNAL_SERVER_ERROR,
                    "Erro interno ao processar requisição: " + detalhe);
        }
    }

    private Throwable obterCausaRaiz(Throwable t) {
        Throwable atual = t;
        while (atual.getCause() != null && atual.getCause() != atual) {
            atual = atual.getCause();
        }
        return atual;
    }

    private void registrarErroInterno(Throwable t) {
        if (getServletConfig() != null) {
            log("Erro interno em " + getClass().getSimpleName(), t);
        }
        t.printStackTrace(System.err);
    }

    protected void enviarJson(HttpServletResponse resp, int status, Object payload) throws IOException {
        resp.setStatus(status);
        resp.setContentType("application/json");
        resp.setCharacterEncoding(StandardCharsets.UTF_8.name());
        OBJECT_MAPPER.writeValue(resp.getWriter(), payload);
    }

    protected void enviarPdf(HttpServletResponse resp, byte[] pdfBytes, String nomeArquivo) throws IOException {
        resp.setStatus(HttpServletResponse.SC_OK);
        resp.setContentType("application/pdf");
        resp.setHeader("Content-Disposition", "inline; filename=\"" + nomeArquivo + "\"");
        resp.setContentLength(pdfBytes.length);
        resp.getOutputStream().write(pdfBytes);
        resp.getOutputStream().flush();
    }

    protected void enviarErro(HttpServletResponse resp, int status, String mensagem) throws IOException {
        enviarJson(resp, status, Map.of("erro", mensagem));
    }
}
