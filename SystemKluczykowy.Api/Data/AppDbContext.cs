using SystemKluczykowy.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace SystemKluczykowy.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public DbSet<Car> Cars => Set<Car>();
    public DbSet<CarLog> CarLogs => Set<CarLog>();
    public DbSet<User> Users => Set<User>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Car>(entity =>
        {
            entity.ToTable("cars");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Brand).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Model).HasMaxLength(100).IsRequired();
            entity.Property(x => x.Registration).HasMaxLength(30).IsRequired();
            entity.Property(x => x.KeyNumber).HasMaxLength(50).IsRequired();
            entity.Property(x => x.QrCode).HasMaxLength(50).IsRequired();
            // Enum KeyStatus zapisywany jako dotychczasowe napisy "FREE"/"IN_USE"/"LOST" –
            // istniejące dane w kolumnie się nie zmieniają, migracja nie jest potrzebna.
            entity.Property(x => x.Status)
                .HasMaxLength(20)
                .IsRequired()
                .HasConversion(
                    status => KeyStatusCodes.ToCode(status),
                    code => KeyStatusCodes.FromCode(code));
            entity.Property(x => x.HeldBy).HasMaxLength(255);
            entity.Property(x => x.ReturnedBy).HasMaxLength(255);
            entity.Property(x => x.LostBy).HasMaxLength(255);
            entity.Property(x => x.Note).HasMaxLength(2000);
            entity.HasIndex(x => x.QrCode).IsUnique();
            entity.HasIndex(x => x.Registration);
        });

        modelBuilder.Entity<CarLog>(entity =>
        {
            entity.ToTable("car_logs");
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Id).HasColumnName("id");
            entity.Property(x => x.CarId).HasColumnName("carid");
            entity.Property(x => x.Username).HasColumnName("username").HasMaxLength(255).IsRequired();
            entity.Property(x => x.Action).HasColumnName("action").HasMaxLength(50).IsRequired();
            entity.Property(x => x.Timestamp).HasColumnName("timestamp").IsRequired();
            entity.Property(x => x.Note).HasColumnName("note").HasMaxLength(2000);

            // Wpis historii zawsze należy do istniejącego klucza. Restrict: klucza z historią
            // nie da się skasować, więc historia nie znika razem z nim.
            entity.HasOne<Car>()
                .WithMany()
                .HasForeignKey(x => x.CarId)
                .OnDelete(DeleteBehavior.Restrict);

            // Historia klucza jest zawsze czytana po carid i sortowana po czasie.
            // Indeks zaczyna się od carid, więc obsługuje też klucz obcy.
            entity.HasIndex(x => new { x.CarId, x.Timestamp });
        });

        modelBuilder.Entity<User>(entity =>
        {
            entity.ToTable("users", table =>
            {
                // Baza pilnuje tych samych zasad co kod: login małymi literami, znana rola.
                table.HasCheckConstraint("CK_users_Username_lowercase", "\"Username\" = lower(\"Username\")");
                table.HasCheckConstraint("CK_users_Role", "\"Role\" IN ('Admin', 'Pracownik')");
            });
            entity.HasKey(x => x.Id);
            entity.Property(x => x.Username).HasMaxLength(User.UsernameMaxLength).IsRequired();
            entity.Property(x => x.DisplayName).HasMaxLength(User.DisplayNameMaxLength).IsRequired();
            entity.Property(x => x.PasswordHash).IsRequired();
            entity.Property(x => x.Role)
                .HasMaxLength(20)
                .IsRequired()
                .HasConversion<string>();
            entity.Property(x => x.IsActive).IsRequired();
            entity.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone").IsRequired();
            entity.HasIndex(x => x.Username).IsUnique();
        });
    }
}