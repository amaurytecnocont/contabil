import sys

def check_python():
    version = sys.version_info
    print(f"Versao do Python: {version.major}.{version.minor}.{version.micro}")
    if version.major < 3:
        print("Erro: O sistema requer Python 3 ou superior.")
        sys.exit(1)
    else:
        print("Python 3 detectado com sucesso.")

if __name__ == "__main__":
    check_python()
