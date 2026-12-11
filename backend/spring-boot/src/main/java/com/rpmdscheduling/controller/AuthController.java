package com.rpmdscheduling.controller;

import com.rpmdscheduling.entity.UserEntity;
import com.rpmdscheduling.repository.UserRepository;
import com.rpmdscheduling.security.JwtService;
import com.rpmdscheduling.security.RolePermissions;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final UserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthController(UserRepository userRepo, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepo = userRepo;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String name = body.getOrDefault("name", "User").trim();
        String role = body.getOrDefault("role", "CUSTOMER").toUpperCase();
        String password = body.getOrDefault("password", "ChangeMe123!");

        UserEntity user = userRepo.findByEmailIgnoreCase(email).orElseGet(UserEntity::new);
        user.setEmail(email);
        user.setFullName(name);
        user.setRole(role);
        user.setPasswordHash(passwordEncoder.encode(password));
        UserEntity saved = userRepo.save(user);

        List<String> perms = RolePermissions.forRole(saved.getRole());
        String token = jwtService.generateToken(saved.getId().toString(), saved.getEmail(), saved.getFullName(), saved.getRole(), perms);
        return ResponseEntity.status(201).body(Map.of(
            "accessToken", token,
            "tokenType", "Bearer",
            "user", Map.of("id", saved.getId(), "name", saved.getFullName(), "email", saved.getEmail(), "role", saved.getRole(), "permissions", perms)
        ));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> body) {
        String email = body.getOrDefault("email", "").trim().toLowerCase();
        String password = body.getOrDefault("password", "");
        UserEntity user = userRepo.findByEmailIgnoreCase(email)
            .orElseThrow(() -> new IllegalArgumentException("Invalid credentials"));
        if (!passwordEncoder.matches(password, user.getPasswordHash())) {
            throw new IllegalArgumentException("Invalid credentials");
        }
        List<String> perms = RolePermissions.forRole(user.getRole());
        String token = jwtService.generateToken(user.getId().toString(), user.getEmail(), user.getFullName(), user.getRole(), perms);
        return ResponseEntity.ok(Map.of(
            "accessToken", token,
            "tokenType", "Bearer",
            "user", Map.of("id", user.getId(), "name", user.getFullName(), "email", user.getEmail(), "role", user.getRole(), "permissions", perms)
        ));
    }

    @GetMapping("/me")
    public ResponseEntity<Map<String, Object>> me(Authentication authentication) {
        if (authentication == null) return ResponseEntity.status(401).body(Map.of("error", "Unauthorized"));
        return ResponseEntity.ok(Map.of("user", authentication.getDetails()));
    }
}
