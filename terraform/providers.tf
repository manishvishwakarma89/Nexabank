locals {
    region="ap-southeast-2"
    name="akirashop-eks-cluster"
    vpc_cidr="10.0.0.0/16"
    azs=["ap-southeast-2a","ap-southeast-2b"]
    public_subnets  = ["10.0.1.0/24", "10.0.2.0/24"]
    private_subnets=["10.0.3.0/24", "10.0.4.0/24"]
    infra_subnets=["10.0.5.0/24", "10.0.6.0/24"]
    tags={
        example=local.name
    }

}

terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 4.0"
    }
  }
}

provider "aws" {
  region = local.region
}
