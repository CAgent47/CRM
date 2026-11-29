from core.customers.repository import CustomerRepository
from core.shared.usecases import CrudUseCases


class CustomerUseCases(CrudUseCases):
    repo = CustomerRepository


customers = CustomerUseCases()
